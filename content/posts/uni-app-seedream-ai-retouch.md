> 环境：uni-app 3.x + Vue3，Android / iOS / H5 多端。模型是火山引擎 Ark 上的豆包 Seedream 4.0（`doubao-seedream-4-0-250828`），接口 `POST /api/v3/images/generations`。
>
> 场景：商品编辑页，运营觉得主图不好看，点开图片，写一句「背景换成纯白，光线柔和一点」，直接出一道新图替换主图。
>
> 一句话结论：**接生图模型半小时就能跑通，真正的坑在「图怎么进去」「结果怎么落地」「钱怎么不被刷」。** 下面按调用顺序，把每一段代码摊开讲。

## 一、先把调用链摊开

| 层 | 文件 | 职责 |
| --- | --- | --- |
| 页面 | `goods/newGoods/index.vue` | 传 `enableRetouch`，提交时把 url 拼成 `img_ids` |
| 上传组件 | `u-upload/u-upload.vue` | 拦截预览、记住下标、把结果写回 `fileList` |
| 弹层 | `components/AiRetouchPopup` | 两阶段 UI、prompt、假进度、取消、保存 |
| 请求层 | `u-upload/aiRetouchApi.js` | 组 payload、图片转 data URL、解析返回、abort |
| 转存 | `utils/resolveDoubaoSeedreamUrl.js` | 识别临时链 → 调后端 `uploadByUrl` |

有两种接入方式，选哪个取决于「结果要追加还是替换」：

- **商品主图**：`v-model:fileList` 就够，组件内部把对应项替换掉，页面不用管；
- **定制单细节图**：图片存在另一个数组里，必须监听 `retouchApply` 手动合并。

## 二、入口：在预览上做手脚

原生 `uni.previewImage` 只有看图功能，用户没地方写提示词。所以上传组件把预览拦下来：

```js
onPreviewImage(previewItem, index) {
    if (!previewItem.isImage || !this.previewFullImage) return;
    let current = 0;
    const urls = [];
    const listIndices = [];
    let imageIndex = 0;
    for (var i = 0; i < this.lists.length; i++) {
        const item = this.lists[i];
        if (item.isImage || (item.type && item.type === "image")) {
            urls.push(item.url || item.thumb);
            listIndices.push(i);          // 预览下标 → 列表下标
            if (i === index) current = imageIndex;
            imageIndex += 1;
        }
    }
    if (urls.length < 1) return;

    if (this.enableRetouch) {
        this.retouchUrls = urls;
        this.retouchListIndices = listIndices;
        this.retouchSwiperCurrent = current;
        this.retouchUiVisible = true;
        return;
    }
    uni.previewImage({ urls, current });
}
```

`listIndices` 是这段的核心：预览里只放图片，`fileList` 里可能夹着视频，**两套下标天然错位**。保存回来必须靠它反查，否则改的是第 2 张、覆盖的却是第 3 项。

页面侧只要三个属性：

```html
<my-upload
    v-model:fileList="mainImages"
    :max-count="9"
    :draggable="true"
    :enableRetouch="true"
    :uploadText="mainImages.length > 0 ? '添加细节图' : '添加主图'"
    @retouch-visible-change="isRetouchVisible = $event"
/>
```

`retouch-visible-change` 用来把整页表单滚动锁住——弹层是全屏的，底下页面还能滚就会穿帮。

## 三、弹层：两个阶段，五组状态

```js
const phase = ref("preview");        // preview | workflow
const prompt = ref("");
const promptMax = 8000;
const processing = ref(false);
const progress = ref(0);
const resultUrl = ref("");
const lastCommand = ref("");         // 上一句指令，用于「重新处理」
const statusText = ref("");
const errorText = ref("");

const sendDisabled = computed(
    () => processing.value || !(prompt.value && String(prompt.value).trim())
);
```

| 阶段 | 顶部 | 中间 | 底部 |
| --- | --- | --- | --- |
| `preview` | 返回 | swiper 全屏图 | AI chip + 假输入框（点一下进 workflow） |
| `workflow` | 返回 / 保存 | 结果图 + 处理遮罩 | 指令回显、输入框、停止、重新处理 |

打开与关闭都要重置，否则上一次的结果会串到下一次：

```js
watch(() => props.show, (v) => {
    if (v) {
        phase.value = "preview";
        const len = safeUrls.value.length;
        swiperCurrent.value = len ? Math.min(Math.max(0, props.initialIndex), len - 1) : 0;
        resetWorkflow();
    } else {
        stopTaskSilent();
        resetWorkflow();
        phase.value = "preview";
    }
});
```

`resetWorkflow()` 里除了清字段，还要调 `abortFn()`——用户点返回时如果还在生成，得把上一个请求掐掉，不然回来会看到一个「幽灵结果」。

## 四、提交：校验、假进度、发请求

```js
function submitTask() {
    if (processing.value) return;
    if (!prompt.value || !String(prompt.value).trim()) {
        uni.showToast({ title: "请输入修图描述", icon: "none" });
        return;
    }
    if (!props.apiUrl || !props.apiKey) {
        uni.showToast({ title: "请在 aiRetouchConfig.js 填写 ARK_API_KEY", icon: "none" });
        return;
    }

    const p = String(prompt.value).trim();
    lastCommand.value = p;
    processing.value = true;
    errorText.value = "";
    resultUrl.value = "";
    statusText.value = "正在处理图片…";
    progress.value = 0;

    clearProgressTimer();
    progressTimer.value = setInterval(() => {
        if (progress.value < 92) progress.value += Math.random() > 0.5 ? 4 : 8;
    }, 380);

    const { promise, abort } = requestDoubaoImageGeneration({
        apiUrl: props.apiUrl,
        apiKey: props.apiKey,
        model: props.model,
        imagePathOrUrl: currentSrc.value,
        prompt: p,
        watermark: props.watermark,
        size: props.imageSize,
    });
    abortFn = abort;

    promise
        .then((url) => {
            clearProgressTimer();
            progress.value = 100;
            resultUrl.value = url;
            processing.value = false;
            statusText.value = "图片处理完成";
        })
        .catch((err) => {
            clearProgressTimer();
            processing.value = false;
            if (err && err.message === "aborted") {
                statusText.value = "已取消";
                return;
            }
            errorText.value = (err && err.message) || "处理失败";
        })
        .finally(() => { abortFn = null; });
}
```

那段 `setInterval` 得说清楚：**它和真实进度没有任何关系**，就是从 0 爬到 92 的动画，成功跳 100、失败清零。好处是不至于让用户觉得死机，坏处是卡在 88% 十秒时，反而更像卡死了。

## 五、图片入参：URL 还是 base64

Ark 的 `image` 字段是字符串数组。网络图直接给 URL 让它自己拉，本地图必须转成 data URL：

```js
export async function buildArkImageField(imagePathOrUrl) {
    const s = String(imagePathOrUrl ?? "").trim();
    if (!s) throw new Error("无图片");
    if (/^data:/i.test(s)) return [s];
    if (/^https?:\/\//i.test(s)) return [s];
    if (/^\/\//.test(s)) return [`https:${s}`];
    return [await localFileToDataUrl(s)];
}
```

本地转 base64 这一段，跨端最容易翻车：

```js
export function inferImageMime(path) {
    const lower = (path || "").toLowerCase();
    if (lower.endsWith(".png")) return "image/png";
    if (lower.endsWith(".webp")) return "image/webp";
    if (lower.endsWith(".gif")) return "image/gif";
    return "image/jpeg";
}

function readFileBase64(filePath) {
    const fs = typeof uni.getFileSystemManager === "function" ? uni.getFileSystemManager() : null;
    if (!fs || typeof fs.readFile !== "function") return Promise.reject(new Error("no-fs"));
    return new Promise((resolve, reject) => {
        fs.readFile({
            filePath,
            encoding: "base64",
            success: (r) => resolve(`data:${inferImageMime(filePath)};base64,${r.data}`),
            fail: reject,
        });
    });
}

function tryReadLocalPaths(filePath) {
    const candidates = [filePath];
    if (filePath.startsWith("file://")) candidates.push(filePath.replace(/^file:\/\//, ""));
    let chain = Promise.reject(new Error("try-local"));
    for (const p of candidates) chain = chain.catch(() => readFileBase64(p));
    return chain;
}
```

`tryReadLocalPaths` 里那个 `chain.catch(...)` 循环是个小技巧：把多个候选路径串成一条 Promise 链，前一个失败自动试下一个，全失败才 reject。

| 输入形态 | 处理 | 代价 |
| --- | --- | --- |
| `https://...` | 原样传 | 图必须公网可访问 |
| 本地临时路径 | 读成 data URL | 5MB 原图，base64 膨胀 1.33 倍 |
| `//cdn...` | 补 `https:` | 无 |
| `data:` | 原样传 | 无 |

好消息是：商品主图在上传控件里已经走过一遍 `/common/upload`，到修图这一步都是自家 https 地址，走最省事的 URL 分支。想做「刚选完图、还没上传就能修」，这段 base64 必须在真机上过一遍——`uni.getFileSystemManager` 是小程序那套 API，App 端不一定有。

## 六、请求与响应：五参数、三种返回

```js
export function requestDoubaoImageGeneration({
    apiUrl, apiKey, model, imagePathOrUrl, prompt, watermark = false, size = "2K",
}) {
    let aborted = false;
    let requestTask = null;

    const promise = (async () => {
        const image = await buildArkImageField(imagePathOrUrl);
        if (aborted) throw new Error("aborted");

        const payload = { model, prompt, image, size, watermark, stream: false };

        return new Promise((resolve, reject) => {
            requestTask = uni.request({
                url: apiUrl,
                method: "POST",
                header: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${apiKey}`,
                },
                data: payload,
                success: (res) => {
                    if (aborted) return reject(new Error("aborted"));
                    const body = res.data;
                    if (!(res.statusCode >= 200 && res.statusCode < 300)) {
                        return reject(new Error(extractErrorMessage(body, res.statusCode)));
                    }
                    if (body?.code === "InvalidParameter" || body?.error) {
                        return reject(new Error(extractErrorMessage(body, res.statusCode)));
                    }
                    const url = pickImageUrl(body);
                    url ? resolve(url) : reject(new Error("未解析到生成图"));
                },
                fail: (err) => {
                    if (aborted) return reject(new Error("aborted"));
                    reject(new Error(err?.errMsg || "请求失败"));
                },
            });
        });
    })();

    const abort = () => {
        aborted = true;
        requestTask?.abort?.();
    };
    return { promise, abort };
}
```

| 参数 | 取值 | 说明 |
| --- | --- | --- |
| `model` | `doubao-seedream-4-0-250828` | 模型 id 硬编码在 config 里 |
| `size` | `2K` | 商品图够用，再大纯烧钱 |
| `watermark` | `false` | 商用图不能带水印 |
| `stream` | `false` | 一次拿完整结果，省得处理分片 |
| `prompt` | 用户输入 | 上限 8000 字，实际没人写这么长 |

返回结构不太统一，三种都出现过，所以解析要写全：

```js
export function pickImageUrl(body) {
    if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { return ""; } }
    const list = body?.data;
    if (!Array.isArray(list)) return "";
    for (const item of list) {
        if (item?.url) return item.url;
        if (item?.b64_json) return `data:image/png;base64,${item.b64_json}`;
        for (const g of item?.generations || []) {
            if (g?.url) return g.url;
            if (g?.b64_json) return `data:image/png;base64,${g.b64_json}`;
        }
    }
    return "";
}

export function extractErrorMessage(body, statusCode) {
    const sc = statusCode != null ? String(statusCode) : "";
    if (!body || typeof body !== "object") return sc ? `HTTP ${sc}` : "请求异常";
    return body.message || body.error?.message || body.msg || (sc ? `HTTP ${sc}` : "请求异常");
}
```

`abort` 也要说清楚：它只断本地 HTTP 连接，**服务端任务照跑、照计费**。所以「取消」按钮的语义是「我不等了」，不是「这次不算」。

## 七、保存：先转存，再替换

生成图挂在火山自己的存储上，链接是临时的，直接写进商品表过几天就裂。所以保存前先判断、再转存：

```js
export const DOUBAO_SEEDREAM_MARKER = "doubao-seedream-4-0";

export function needsDoubaoSeedreamConversion(url) {
    if (typeof url !== "string" || !url.trim()) return false;
    if (url.includes(DOUBAO_SEEDREAM_MARKER)) return true;
    if (/volces\.com/i.test(url) && /ark-content-generation|tos-cn-beijing/i.test(url)) return true;
    return false;
}

export async function resolveDoubaoSeedreamUrlCached(url, cacheMap) {
    if (!needsDoubaoSeedreamConversion(url)) return url;
    if (cacheMap?.has(url)) return cacheMap.get(url);
    const res = await uploadByUrl({ fileUrl: url, attachType: 10, id: 1 });
    const serverUrl = res?.data?.url || res?.data?.accessUrl || res?.data;
    if (!serverUrl) throw new Error("未解析到服务器图片地址");
    cacheMap?.set(url, serverUrl);
    return serverUrl;
}
```

后端那个转存接口很简单，就是把第三方 URL 拉下来存到自己的存储：

```js
// api/file/index.js
export const uploadByUrl = (data) => {
    return request("/common/uploadByUrl", { method: "POST", data });
};
```

然后写回列表项：

```js
async function applyResult() {
    if (!resultUrl.value) return;
    let finalUrl = resultUrl.value;
    if (needsDoubaoSeedreamConversion(finalUrl)) {
        uni.showLoading({ title: "同步到服务器…", mask: true });
        try {
            finalUrl = await resolveDoubaoSeedreamUrlCached(finalUrl);
        } catch (e) {
            uni.showToast({ title: e?.message || "图片转存失败", icon: "none" });
            return;
        } finally {
            uni.hideLoading();
        }
    }
    emit("apply", { url: finalUrl, swiperIndex: swiperCurrent.value });
}
```

组件收到 `apply` 之后，替换的是**原始列表里那一项**：

```js
onRetouchPopupApply({ url, swiperIndex }) {
    const listIdx = this.retouchListIndices[swiperIndex];
    if (listIdx == null || listIdx < 0) return;

    const list = this.fileList.slice();
    const prev = list[listIdx];
    const retouchOk = { url, thumb: url, status: "success", message: "" };
    const next =
        typeof prev === "string" ? { ...retouchOk }
        : prev && typeof prev === "object" ? Object.assign({}, prev, retouchOk)
        : { ...retouchOk };

    list.splice(listIdx, 1, next);
    this.$emit("update:fileList", list);              // 页面 v-model 自动更新
    this.$emit("retouchApply", { index: listIdx, url, file: next });
}
```

`prev` 那三行分支不是多余：列表项可能是字符串、对象、甚至空位，`Object.assign` 能保留原有字段（上传时间、服务端 id），只覆盖 url。

但这里有个体验问题：**原地覆盖，旧图没有留底**。运营改了三版发现第一版最好，已经找不回。要么让用户「原图 / 生成图」二选一，要么至少留一次撤销。

## 八、页面侧两种接法

**商品主图**：靠 `v-model` 自动同步，提交时把 url 拼成逗号串：

```js
for (let i = 0; i < mainImages.value.length; i++) {
    const item = mainImages.value[i];
    imgFiles.push(typeof item === "string" ? item : item.url);
}
// ...
formData.img_ids = imgFiles.join(",");
```

**定制单细节图**：图不在上传组件的 `fileList` 里，而是页面自己的 `detailImg` 数组，所以要接 `retouchApply` 手动合并，还要守住 7 张上限：

```js
const onDetailRetouchApply = (payload) => {
    if (isReadonly.value) return;
    const url = payload?.url || payload?.file?.url || payload?.file?.thumb;
    if (!url || typeof url !== "string") return;
    if (detailImg.value.length >= 7) return;
    detailImg.value.push({ url });
    tempDetailFileList.value = [];
};
```

同一套弹层，两种消费方式——选型标准就一条：**结果要不要追加到另一个数组里**。要，就用 `retouchApply`；不要，`v-model` 最省事。

## 九、多端直连的三个现实问题

把 Key 放前端、浏览器直接请求 Ark，真机上会撞三堵墙：

1. **H5 大概率被 CORS 拦**。`ark.cn-beijing.volces.com` 不是给浏览器直连设计的，预检过不去，用户只看到「请求失败」。
2. **App 端读本地文件缺 API**。`uni.getFileSystemManager` 是小程序那套，App 端不一定有；兜底 `fetch(filePath)` 在 `file://` 下也常失败。
3. **小程序要配域名白名单**。`request 合法域名`里没有第三方域名就发不出去，而这个域名随时可能变。

| | 前端直连 | 服务端代理 |
| --- | --- | --- |
| 密钥 | 打进安装包，等于公开 | 只存在服务端 |
| 多端 | H5 撞 CORS、小程序要白名单 | 一套接口全平台通吃 |
| 配额 | 拦不住，谁都能刷 | 按用户/按天限次 |
| 排障 | 只能去用户手机上抓 | 服务端有日志、耗时、计费记录 |

所以这层调用本来就该在服务端，前端直连只在「本地调试、验证效果」阶段成立。

## 十、六个坑，最后一个最要命

1. **`uni.request` 没设 timeout**：走平台默认（约 60 秒），2K 图 + 长 prompt 有可能顶到超时，用户只看到「请求失败」。
2. **预览下标和列表下标混用**：不用 `listIndices` 反查就会改错图。
3. **`@tap="openWorkflow"` 直接传函数**：事件对象会被当成预设文案塞进输入框，界面上出现 `[object Object]`，要写 `openWorkflow()`。
4. **返回结构只认一种**：只取 `data[0].url`，碰上 `b64_json` 或 `generations` 就报「未解析到生成图」。
5. **临时链没转存**：靠 URL 特征判断是权宜之计，火山一换域名就静默失效。更稳的做法是**凡是 AI 结果无条件转存**。
6. **API Key 写在前端**：

```js
export const ARK_API_KEY = "ark-xxxxxxxx";   // 会被打进 App 包
```

注释写着「密钥请勿提交到公开仓库」，但它确实在仓库里，也在安装包里。解包就能拿到，拿去跑自己的业务，账单记在你头上。这条没有折中方案，必须改服务端代理。

## 十一、上线前的一张检查表

- [ ] Key 已挪到服务端？前端只调自己的 `/ai/retouch`？
- [ ] 有按用户的次数配额？有记录「谁、哪张图、什么 prompt、耗时、结果」？
- [ ] AI 结果是否**无条件**转存到自有存储？
- [ ] `timeout` 是否显式设置（建议 120s），超时文案是否人话？
- [ ] 进度条是真进度还是动画？动画的话别写百分比。
- [ ] 「取消」的文案是否和它的真实语义一致？
- [ ] 商品图外发给第三方模型，合规过了吗？

最后说句感受：这类功能代码量很小，一个弹层加一个请求就完事，但它同时踩在**钱、合规、数据持久化**三条线上。写的时候觉得是「接个接口」，上线之后才发现是「接了个要长期养的账」。
