> 本文基于精臣 UTS 插件 `niimbot-jcsdk` v2.0.x，在 Android 与 iOS 真机 + 自定义基座上实测。

如果在 uni-app 项目里要做「扫码入库 → 打一张 50×30mm 的标签贴上去」这种流程，绕不开蓝牙标签打印机。国内用得最多的是精臣（NIIMBOT），官方提供了 UTS 插件 `niimbot-jcsdk`。

这个插件有两个前置事实必须先说清楚：**它是付费插件，且只支持 App 端**（H5 / 小程序用不了）；**必须在自定义基座或正式包里跑**，标准基座没有原生模块。

## 一、整体流程

一次完整打印分六步：

```
连接打印机 → 查询状态 → 构建标签内容 → 渲染成位图 → 下发打印 → 监听结果
```

插件把「渲染成位图」这一步封装掉了：你给它一份 **specification JSON**（描述每个元素的位置、内容、样式），它负责画图并转成打印机认识的命令。

## 二、坐标系：一切都是毫米

这是最容易踩的一步。**插件里所有坐标、尺寸单位都是毫米（mm），不是 px。** 标签纸是 50×30mm，你就按 50×30 来写，不要换算成像素。

以 50×30mm 标签为例，常用布局：

| 区域 | 位置 (x, y) | 尺寸 (w, h) | 内容 | 字号 |
| --- | --- | --- | --- | --- |
| 标题 | (3, 3) | 44 × 5 | 公司名 / 单据类型 | 3 |
| 二维码 | (3, 9) | 18 × 18 | 单据编号 | — |
| 字段 1 | (24, 9) | 23 × 3.5 | 物料名称 | 2 |
| 字段 2 | (24, 13.5) | 23 × 3.5 | 规格型号 | 2 |
| 字段 3 | (24, 18) | 23 × 3.5 | 数量 / 批次 | 2 |
| 底部条码 | (3, 24) | 44 × 5 | 条码号 | 1.8 |

## 三、连接打印机

```js
import * as JC from '@/uni_modules/niimbot-jcsdk'

const connect = async () => {
  // 1. 扫描附近设备（蓝牙需先拿到系统权限）
  const devices = await JC.scanDevices()
  const target = devices.find((d) => d.name.includes('NIIMBOT') || d.name.includes('B1'))
  if (!target) return uni.showToast({ title: '未找到打印机', icon: 'none' })

  // 2. 连接
  await JC.connect(target.mac || target.uid)

  // 3. 查询状态
  const status = await JC.getPrinterStatus()
  console.log(status)
}
```

**注意 `isConnected`**：部分版本里它返回的是一个**对象**而不是布尔值，直接 `if (JC.isConnected)` 判断永远为真。要么读对象里的字段，要么以连接回调 / 后续指令是否报错为准。

## 四、构建标签内容

### 4.1 颜色从 specification JSON 里解析

插件并不接受「红色」这种字符串，颜色需要按它约定的格式写。实践中最省事的做法是：写一个颜色常量表，打印前统一解析进 specification。

```js
const COLORS = {
  black: '#000000',
  red: '#E60012',
}

const text = (x, y, w, h, value, fontSize, color = '#000000') => ({
  type: 'text',
  x, y, width: w, height: h,
  value,
  fontSize,
  color: COLORS[color] || color,
})
```

### 4.2 拼装 specification

```js
const buildSpec = (data) => ({
  width: 50,
  height: 30,
  elements: [
    text(3, 3, 44, 5, '入库单', 3),
    { type: 'qrcode', x: 3, y: 9, width: 18, height: 18, value: data.code },
    text(24, 9, 23, 3.5, data.name, 2),
    text(24, 13.5, 23, 3.5, data.spec, 2),
    text(24, 18, 23, 3.5, `数量 ${data.qty}`, 2),
    { type: 'barcode', x: 3, y: 24, width: 44, height: 5, value: data.code },
  ],
})
```

**文字行高要留余量**：`height` 给得刚好等于 `fontSize` 时，中文字体容易上下被裁，建议 `height ≈ fontSize × 1.5`。

## 五、下发打印

```js
const print = (data, copies = 1) => {
  return new Promise((resolve, reject) => {
    JC.printLabel({
      spec: JSON.stringify(buildSpec(data)),
      copies,
      copies,           // 见下文「坑 2」
      onSuccess: () => resolve(true),
      onError: (e) => reject(e),
    })
  })
}

try {
  await print(row, 2)
  uni.showToast({ title: '打印中…' })
} catch (e) {
  uni.showToast({ title: '打印失败：' + (e?.msg || e), icon: 'none' })
}
```

**把回调包成 Promise** 是最值得先做的一步：插件走的是 `onSuccess/onError` 回调风格，直接写会让业务代码层层嵌套，也接不上 `async/await`。

## 六、五个坑

1. **`isConnected` 返回对象**：不是布尔值，`if` 判断永远成立。以上一次指令结果为准，或读对象内的字段。
2. **份数要传两遍**：有的版本 `copies` 只在顶层生效，有的只看内层参数，两处都传最稳。
3. **错误回调的时序**：`onError` 可能在 `printLabel` **返回之后**才异步触发，包 Promise 时先 `resolve` 再写日志会漏掉错误——只在回调里 settle。
4. **错误码表没导入**：如果照着示例写了 `PRINT_ERROR_CODE_MAP[code]`，却只 import 了 `LINE_MODE_TYPE, QR_CODE_TYPE`，错误回调里会直接 `ReferenceError`，错误信息被吞掉，看起来就是「点了没反应」。
5. **必须真机 + 自定义基座**：标准基座没有原生模块，模拟器没有蓝牙；H5 / 小程序端直接不可用。

## 七、小结

- 单位是毫米，50×30mm 就按 50×30 写；
- 六步流程固定：连接 → 状态 → 构建 spec → 渲染 → 打印 → 监听；
- 连接判断别信 `isConnected`，份数传两遍，错误处理全放进回调；
- 真机 + 自定义基座是硬性前提。

按这套走下来，从扫码到出标签的闭环在两个平台上都能稳定跑通。
