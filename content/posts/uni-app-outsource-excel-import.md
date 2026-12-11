> 环境：uni-app 3.x + Vue3（Vite 5），HBuilderX 打包 App。覆盖 Android / iOS / H5 三条选文件路径。
>
> 对象：`src/utils/outsourceExcel.js`，582 行，导出了 7 个函数。
>
> 场景：外购单开单页点「导入」，用户选一个 `.xls/.xlsx`，上传给后端解析成商品明细行。

页面上只有一个「导入」按钮，组件薄得几乎没有逻辑，真正的活全在这个 582 行的工具文件里。它要解决三件事：**把文件从系统里选出来**、**把五花八门的路径压成一种形态**、**把文件送到 `uploadFile` 能认的位置**。下面按文件的组织顺序逐段拆。

## 一、文件全景：7 个导出，三类职责

| 函数 | 职责 | 谁在用 |
| --- | --- | --- |
| `chooseOutsourceExcelFile` | 选文件，内部按平台分三套实现 | 组件点击时调 |
| `prepareOutsourceExcelFile` | 上传前准备，App 端落沙盒 | 选完文件后调 |
| `copyTempFileToNamedPath` | 复制到 `_doc/` 并返回本地 URL | 被上面两个复用 |
| `normalizeAppPickedFile` | 路径归一，把五种形态压成 `{path,name}` | 内部（未导出） |
| `buildSupplierListFromQuotedtl` | 后端返回的扁平行 → 页面要的分组结构 | 导入成功后调 |
| `getFileNameFromPath` | 从路径里取文件名并解码 | 上面几个共用 |
| `getOutsourceFileExt` / `isOutsourceExcelName` | 取扩展名 / 判断是不是 Excel | 组件做前置校验 |

三条主线很清楚：**选择（choose）→ 归一（normalize + copy）→ 交付（prepare）**。最后那个 `buildSupplierListFromQuotedtl` 属于「回来之后」的事，放在文末单说。

## 二、入口：一个函数，三套实现

对外只暴露一个 `chooseOutsourceExcelFile`，内部用条件编译分流：

```js
export const chooseOutsourceExcelFile = () => {
  // #ifdef APP-PLUS
  return withTimeout(chooseAppExcelFile(), 5 * 60 * 1000, "选择文件超时，请重试");
  // #endif
  // #ifdef H5
  return new Promise((resolve, reject) => {
    uni.chooseFile({
      count: 1, type: "file", extension: [".xls", ".xlsx"],
      success: (res) => {
        const f = res.tempFiles[0];
        resolve({ path: f.path, name: f.name || getFileNameFromPath(f.path) });
      },
      fail: (err) =>
        reject(new Error(/cancel/i.test(err?.errMsg || "") ? "cancel" : err?.errMsg || "选择文件失败")),
    });
  });
  // #endif
  return Promise.reject(new Error("当前平台暂不支持导入 Excel 文件"));
};
```

两个容易忽略的点：条件编译块里**必须 `return`**，不能靠变量赋值，否则打包后某个平台会落空；末尾那句 `Promise.reject` 是兜底，保证在没命中的平台上调用方拿到的是一个明确的 Error，而不是 `undefined.then is not a function`。

## 三、Android：自己起一个 Intent

`uni.chooseFile` 的 `type: "file"` 在 App 端没有实现，所以这一段只能写原生：

```js
const main = plus.android.runtimeMainActivity();
const Intent = plus.android.importClass("android.content.Intent");
const intent = new Intent(Intent.ACTION_GET_CONTENT);
intent.setType("*/*");
intent.addCategory(Intent.CATEGORY_OPENABLE);

const PICK_CODE = 20307;
const previous = main.onActivityResult;
main.onActivityResult = function (requestCode, resultCode, data) {
  if (requestCode !== PICK_CODE) return previous?.(requestCode, resultCode, data);
  if (resultCode !== -1) return reject(new Error("cancel")); // RESULT_OK 恒为 -1
  ...
};
main.startActivityForResult(intent, PICK_CODE);
```

`plus.android.startActivityForResult` 文档里没有，回调也不触发，唯一能拿到结果的办法就是重写 `Activity.onActivityResult`。这里所有数字都是硬编码的：`RESULT_OK = -1`、`requestCode` 自选 20307、`ACTION_GET_CONTENT` 靠 `importClass` 取常量。改这段代码时别把这些当成 magic number，它们在 Android 侧都是固定的。

## 四、content:// 的三级读取

Android 10 之后分区存储生效，`_data` 列经常为空，能拿到的只是 `content://`，而 `uploadFile` 只认文件路径。于是有了这个函数：

```js
const resolver = main.getContentResolver();
plus.android.importClass(resolver);
const input = resolver.openInputStream(uri);

const File = plus.android.importClass("java.io.File");
const FileOutputStream = plus.android.importClass("java.io.FileOutputStream");
const out = new FileOutputStream(new File(main.getCacheDir(), `outsource_${Date.now()}.xlsx`));

let copied = false;
try { plus.android.importClass("android.os.FileUtils").copy(input, out); copied = true; } catch (e) {}
if (!copied) { try { input.transferTo(out); copied = true; } catch (e) {} }
if (!copied) { /* 8KB 字节流循环 write */ }
```

| 降级层级 | 手段 | 备注 |
| --- | --- | --- |
| 一层 | `FileUtils.copy` | 最快，但部分 ROM 没有这个方法 |
| 二层 | `InputStream.transferTo` | API 26+，低版本直接抛 |
| 三层 | 8KB `byte[]` 循环 | 最慢但一定能跑 |

函数末尾有三处必须做的事：`file.length() <= 0` 判空（否则得到一个 0 字节文件，上传后后端只会说「模板无数据」，排查方向全歪）、`finally` 里关流、失败时 `return ""` 而不是抛错。返回空串是刻意的——上层统一弹「无法读取所选文件，请先将文件保存到手机存储后重试」，比把 Java 异常抛给用户看要好。

## 五、iOS：两个回调都可能是成功

```js
if (typeof plus.io.chooseFile !== "function") {
  return reject(new Error("当前设备暂不支持系统文件选择"));
}
plus.io.chooseFile(
  { title: "选择外购单模板", multiple: false, filter: ".xls,.xlsx" },
  (res) => { const p = pickPathFromPlusFileResult(res); p ? resolve(p) : reject(new Error("未选择文件")); },
  (err) => {
    if (/cancel|取消/i.test(String(err?.message || err?.errMsg || err))) return reject(new Error("cancel"));
    const p = pickPathFromPlusFileResult(err);   // 某些版本把结果塞在 fail 里
    p ? resolve(p) : reject(new Error(err?.message || "选择文件失败"));
  }
);
```

`plus.io.chooseFile` 不在官方文档里，所以先做存在性判断；`filter` 是逗号分隔的**字符串**不是数组，部分系统版本会忽略；`fail` 回调里也要尝试解析一次结果，这个写法看着别扭，但在实际机型上确实遇到过「选完文件却走了 fail」。

## 六、H5：最短的一条分支

`uni.chooseFile` 返回 `blob:` 路径，浏览器环境可以直接交给 `uploadFile`，所以 H5 分支不需要落沙盒，代码只有十几行。唯一要记住的是 `blob:` 的生命周期只在当前页面，刷新或跳转就失效，想复用必须先上传换真实 URL。

## 七、normalizeAppPickedFile：把五种路径压成一种

选完之后不直接上传，先过一层归一。这一步是整个文件里分支最多的函数：

| 拿到的形态 | 处理方式 |
| --- | --- |
| `content://...` | 先 `resolveAndroidContentPath`，再走内容流复制 |
| `/storage/...` 绝对路径 | 直接复制到沙盒 |
| `file://...` | 复制失败时原样返回，能直接用 |
| 路径没扩展名 | 按 `.xlsx` 兜底 |
| 复制失败 | `copy → toLocalURL(5s) → file://` 拼接，三级降级 |

```js
if (/^content:\/\//i.test(path)) {
  let resolved = resolveAndroidContentPath(path) || copyAndroidContentUriToCache(path, name);
  if (!resolved) throw new Error("无法读取所选文件，请先将文件保存到手机存储后重试");
  path = resolved;
}
const ext = getOutsourceFileExt(name) || getOutsourceFileExt(path) || ".xlsx";
const copied = await copyTempFileToNamedPath(path, `outsource_${Date.now()}${ext}`);
return { path: copied, name: name || `外购单${ext}` };
```

注意它的返回值和入参同名不同义：入参可能是 URI，返回值一定是沙盒里的 `file://` 地址。

## 八、copyTempFileToNamedPath：为什么要落 `_doc/`

```js
plus.io.resolveLocalFileSystemURL(tempFilePath, (entry) => {
  plus.io.resolveLocalFileSystemURL("_doc/", (root) => {
    root.getDirectory(`outsource_import/${Date.now()}`, { create: true }, (dir) => {
      entry.copyTo(dir, fileName, (copied) => resolve(copied.toLocalURL()), reject);
    }, reject);
  }, reject);
}, reject);
```

三个原因：`content://` 不能直接上传；临时文件随时可能被系统清理；复制后拿到的 `file://` 地址 `uploadFile` 才认。放在 `_doc/`（应用私有目录）而不是 `_downloads/`，是因为前者不需要存储权限。目录按 `Date.now()` 分，避免同一文件名反复覆盖；`toLocalURL()` 而不是 `toURL()`，后者在部分机型上返回的是 `file:///storage/...` 这种不可读路径。

## 九、withTimeout：三段超时不是随便定的

```js
const withTimeout = (promise, ms, message) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    Promise.resolve(promise).then(
      (v) => { clearTimeout(timer); resolve(v); },
      (e) => { clearTimeout(timer); reject(e); }
    );
  });
```

| 环节 | 超时 | 依据 |
| --- | --- | --- |
| 等用户选文件 | 5 分钟 | 人工操作，找文件慢是常态 |
| prepare（复制/归一） | 15 秒 | 本地 IO，超过就是卡住了 |
| 上传解析 | 120 秒 | 后端要读表、校验、回数据 |

把选文件也设成 15 秒是最常见的错误——用户还在文件管理器里翻目录，这边已经判超时了。

## 十、三个小工具，撑起了所有边界判断

```js
export const getFileNameFromPath = (path = "") => {
  const clean = String(path || "").split("?")[0].split("#")[0];
  const name = clean.split(/[\\/]/).pop() || "";
  try { return decodeURIComponent(name); } catch (e) { return name; }
};

export const getOutsourceFileExt = (nameOrPath = "") =>
  (String(nameOrPath || "").match(/\.(xls|xlsx)$/i) || [""])[0].toLowerCase();

export const isOutsourceExcelName = (name = "") => /\.(xls|xlsx)$/i.test(String(name || ""));
```

`decodeURIComponent` 必须包 `try/catch`：文件名里出现裸 `%` 时它会抛 `URIError`，一个纯工具函数把整条链路带崩不值当。`getOutsourceFileExt` 返回带点的扩展名（用于拼文件名），`isOutsourceExcelName` 只做布尔判断（用于前置校验），两个别混用。

## 十一、交棒：准备完只做一件事

到 `prepareOutsourceExcelFile` 返回 `{ path, name }`，这个文件的使命就结束了，剩下由接口层接手：

```js
uni.uploadFile({
  url: baseUrl + "/saleOrder/importOutsourceExcel",
  filePath, name: "file", timeout: 120000,
  header: { Authorization: `Bearer ${token}` }, formData: {},
});
```

响应要兼容两种结构（信封 `{code,data:{rowList}}` 和裸 `{rowList}`），判定顺序是「HTTP 2xx → 有无业务信封 → 载荷里有没有 rowList」，三层都留口子才不会被环境差异打崩。失败记得 `reject(new Error(msg))`，传对象会让上层拿不到文案。

## 十二、回来之后：buildSupplierListFromQuotedtl

后端返回的是一张扁平行，页面要的是「供应商 → 明细行」两层结构，这个函数负责转换：

```js
const spKey = (r) => `${r.spid ?? r.sp_id ?? ""}@@${String(r.spname ?? r.spName ?? "").trim()}`;
for (const raw of arr) {
  const k = spKey(raw);
  if (!byKey.has(k)) byKey.set(k, { cpny: item.spname, id: item.spid, cpal: item.spcpal, fetchList: [] });
  byKey.get(k).fetchList.push({
    ...item,
    index: sup.fetchList.length + 1,
    poamt: hasPoamt ? item.poamt : qtyNum && item.purprice != null ? multiply(item.purprice, qtyNum, 2) : "",
    img_ids: imgToCsv(item.img_ids),
    actualSize: attachment(item.actualSize, item.file_url) || "",
  });
}
```

三个细节：**分组键用 `spid + 供应商名`**，只按 id 会在「同 id 不同名」时错并，只按名字会在重名时错并；**`poamt` 缺省要自己算**，用 `采购价 × 数量` 补，否则合计列是空的；**图片和附件统一成数组**，`img_ids` 转逗号串、`actualSize` 转 `[{url}]`，页面组件只认这两种形态。

## 十三、复用这份文件的四条约定

1. **一个入口函数 + 条件编译**，平台差异全部封在文件里，上层只认 `{ path, name }`；
2. **一切路径先归一**，凡是不以 `file://` 结尾的，都当成不可信；
3. **失败返回明确状态**（`""` 或 `Error`），不把原生异常抛给业务层；
4. **超时按环节分级**，人工操作给足时间，IO 和接口才收紧。

按这四条写，同样的选文件能力复用到采购单、调拨单、客户导入，基本只要换一个接口地址和字段映射，这个文件可以原样搬走。
