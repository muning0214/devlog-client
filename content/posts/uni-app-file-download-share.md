> 环境：uni-app 3.x + Vue3，App（Android / iOS）为主，H5 与小程序在涉及差异处标注。
>
> 对象：`pages/workbench/fileManagement/index.vue` 里「点开一个文件」这条链路。
>
> 结论先行：`uni.downloadFile` 只给你一个随机临时路径，直接分享出去，文件名是一串谁也看不懂的字符。**要分享得像样，必须先落盘改名。**

## 一、三种「分享」，其实是三条路

文件管理里点一个文件，用户以为是一件事，代码里是三件：

| 场景 | 用的 API | 平台 | 硬限制 |
| --- | --- | --- | --- |
| 图片存到相册 | `uni.saveImageToPhotosAlbum` | App / 小程序 | 需要相册写入权限 |
| 图片发给别人 | `uni.shareWithSystem` | **仅 App** | `type` 只支持 `text` / `image` |
| 文档打开 / 转发 | `uni.openDocument({ showMenu: true })` | App / 小程序（H5 交浏览器） | 只认 7 种格式，没有 zip |

前两个是「我主动把文件送出去」，第三个是「我打开它，让系统把转发菜单递过来」。三条路的共同前置动作是一样的：**先把网络文件下载到本地，并且改成真实文件名**。

## 二、下载：只有临时路径，没有文件名

```js
uni.downloadFile({
  url: item.accessUrl,
  success: (res) => {
    if (res.statusCode === 200) {
      let filePath = res.tempFilePath; // 形如 _doc/uniapp_temp/1700000000.jpg
    }
  },
});
```

`tempFilePath` 有两个特点：**路径随机、文件名也随机**（时间戳或哈希）。Android 落在 `_doc/uniapp_temp/`，iOS 落在应用沙盒的 tmp 下，两端形态还不一样。

后果很具体：直接拿它去分享，对方收到的就是 `1700000000.jpg`。用户想找「报价单 2026-10.pdf」，结果收到一串数字。

## 三、改名：为什么必须再复制一次

```js
const copyTempFileToNamedPath = (tempFilePath, fileName) => {
  plus.io.resolveLocalFileSystemURL(tempFilePath, (entry) => {
    plus.io.resolveLocalFileSystemURL("_doc/", (root) => {
      const dirName = `share/${Date.now()}`;      // 每次独立子目录，避免重名覆盖
      root.getDirectory(dirName, { create: true }, (dir) => {
        entry.copyTo(dir, fileName, () => {
          resolve(plus.io.convertLocalFileSystemURL(`_doc/${dirName}/${fileName}`));
        }, reject);
      }, reject);
    }, reject);
  }, reject);
};
```

三个原因：

1. 临时路径的文件名不可控，改不了名，只能复制成新名字；
2. 同名文件反复下载会互相覆盖，所以目录按 `Date.now()` 分；
3. 系统分享面板、第三方应用标题栏展示的都是**文件名**，这一步决定了对方看到什么。

`plus.io.convertLocalFileSystemURL` 别省：`copyTo` 回调拿到的是相对路径，`shareWithSystem` 要的是系统绝对路径，少了这次转换就会失败。

非 App 端直接返回原路径——H5 的下载文件名由响应头 `Content-Disposition` 决定，前端改不了。

## 四、文件名是怎么拼出来的

```js
const getShareFileName = (name, url, fallbackExt = "") => {
  let fileName = String(name || "")
    .split(/[\\/]/)
    .pop()                              // 去掉目录部分
    .replace(/[\\/:*?"<>|]/g, "_")      // 过滤文件系统非法字符
    .trim();
  if (!fileName) fileName = `文件_${Date.now()}`;
  if (!/\.[a-zA-Z0-9]{1,8}$/.test(fileName)) {
    const match = String(url).split("?")[0].match(/\.([a-zA-Z0-9]{1,8})$/);
    fileName += match ? `.${match[1]}` : fallbackExt;   // 没后缀就从 URL 补
  }
  return fileName;
};
```

| 后端给的名字 | 处理结果 |
| --- | --- |
| `合同/2026/报价单` | `报价单`（去掉目录，没后缀就从 URL 补） |
| `图纸:V2?.pdf` | `图纸_V2_.pdf`（非法字符换成下划线） |
| 空字符串 | `文件_1730000000.jpg`（兜底，不会出现空名） |

最容易忽略的是 `:` 和 `?`：它们在 Android 文件系统里非法，`copyTo` 会直接失败，而且报错信息不会告诉你是哪个字符犯了规。

## 五、图片：预览里长按，而不是点分享按钮

```js
previewOptions.longPressActions = {
  itemList: ["保存图片", "分享图片"],
  itemColor: "#333333",
  success: ({ tapIndex, index }) => {
    const actionIndex = typeof tapIndex === "number" ? tapIndex : index;
    handlePreviewLongPress(validUrls[index] || currentUrl, actionIndex, names[index]);
  },
};
uni.previewImage(previewOptions);
```

`longPressActions` 只有 App 端支持，所以整段包在 `#ifdef APP-PLUS` 里。回调里 `tapIndex` / `index` 两个字段不同版本都可能出现，取到哪个用哪个，这行兼容不能省。

长按之后分两件事：

```js
if (actionIndex === 0) await uni.saveImageToPhotosAlbum({ filePath });   // 存相册
if (actionIndex === 1) {
  uni.shareWithSystem({ type: "image", imageUrl: plus.io.convertLocalFileSystemURL(filePath) });
}
```

这里有个官方文档里写得很清楚、但很容易被忽略的限制：**`shareWithSystem` 只有 App 端有，且 `type` 只支持 `text` 和 `image`**；Android 高版本对私有路径的图片也不友好，脚本注释那句「只能分享相册里的图片」不是传说。所以更稳的路径反而是：先 `saveImageToPhotosAlbum` 存相册，再让用户从相册转发——多一步，但两端都不会翻车。

另外两个细节：`saveImageToPhotosAlbum` 第一次会弹系统权限，用户拒绝之后不会再弹，代码里必须给一条「去设置里开权限」的引导；`shareWithSystem` 的 `imageUrl` 要绝对路径，传 `_doc/...` 会静默失败。

H5 端没有长按菜单，也没有 `shareWithSystem`，只能靠浏览器自带的长按保存或右键另存。

还有一个只在 iOS 上冒出来的坑：用 `shareWithSystem` 分享到微信时 `href` 是必填的，不带链接会直接失败——分享图片也一样，得随便给一个落地页地址。

## 六、文档：openDocument 的三条边界

```js
uni.openDocument({ filePath, showMenu: true });
```

**边界一：只有 7 种格式。** `doc / docx / xls / xlsx / ppt / pptx / pdf`，压缩包不在名单里，`.zip` 传进去必然失败。

**边界二：`fileType` 可以不传，但后果自负。** 这个参数是存在的（支付宝小程序必填，其它平台非必填），这里没传，所以完全靠文件后缀推断类型——后端返回的文件名一旦丢了后缀，就是一句「打开失败」。

**边界三：`showMenu` 在 App 端并没有文档承诺的效果。** 官方参数表里它的平台支持只标了微信 / 支付宝 / 快手小程序；App 端传了不报错，但真正决定能不能转发的是打开它的那个第三方应用（WPS、系统预览）自己的菜单。

平台行为也不一样：iOS 在当前应用内打开，Android 交给系统去找应用、**没装就真的打不开**，H5 是丢给浏览器。

那压缩包怎么办？没有现成的官方 API —— `shareWithSystem` 不支持 `type: "file"`。能走的路只有三条：让后端给一个下载/预览链接、前端复制链接发出去；接一个原生分享插件（uts）；或者老老实实提示「请下载后用电脑解压」。想省事的那条路，其实不存在。

## 七、把链路补齐：缓存与降级

现在的实现是「点一次下一次」，同一个文件看三次就下三次。两处可以补：

```js
const localCache = new Map();          // accessUrl → 本地绝对路径
const resolveLocal = async (item) => {
  if (localCache.has(item.accessUrl)) return localCache.get(item.accessUrl);
  const path = await downloadAndRename(item);
  localCache.set(item.accessUrl, path);
  return path;
};
```

缓存有两个前提：文件可能被用户手动删掉，用之前要 `resolveLocalFileSystemURL` 探一下还在不在；`_doc/share/<ts>/` 只增不减，得配一个清理策略，否则应用体积会慢慢涨上去。

H5 端没有系统分享，最省事的降级是造个看不见的 `a` 标签：

```js
const a = document.createElement("a");
a.href = url;
a.download = fileName;   // 跨域时浏览器会忽略这个属性
a.click();
```

`download` 只在同源（或后端放开了 CORS）时生效，跨域会退化成「浏览器直接打开预览」；真正可靠的办法还是让后端在响应头里带 `Content-Disposition: attachment; filename=...`。

## 八、六个坑，按踩到的频率排

1. **直接分享临时路径**：名字随机、对方不知道是什么。必须先改名再发，这是最常见的一个。
2. **不判 `statusCode`**：404 的 HTML 错误页也会被当成文件打开，表现是「打开一片空白」。
3. **相册权限被拒后无引导**：第二次点保存什么都不会发生，用户以为功能坏了。
4. **`shareWithSystem` 传相对路径**，或指望它分享非图片：前者静默失败，后者直接不支持。
5. **拿 `openDocument` 打开压缩包 / 无后缀文件**：官方只认 7 种格式，其余一律失败。
6. **无进度、无超时、无缓存**：大文件只能干等，重复点击重复下载。

## 九、小结：按文件类型选路

| 文件类型 | 下载 | 改名 | 出口 |
| --- | --- | --- | --- |
| 图片（jpg/png/…） | `downloadFile` | 是 | 预览长按 → 存相册 → 从相册转发 |
| 文档（pdf/doc/xls/ppt） | `downloadFile` | 是 | `openDocument`（可带 `fileType`） |
| 压缩包 / 未知类型 | `downloadFile` | 是 | 复制链接发出去，或接原生分享插件 |

一句话总结：**下载负责把字节拿到本地，改名负责让它像个人，分享负责把出口交给系统。**三步里改名最不起眼，却是唯一一步「不做也能跑、但用户一定会骂」的。
