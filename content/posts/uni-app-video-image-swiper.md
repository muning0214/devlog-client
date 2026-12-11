> 本文所有代码在 Android 真机与 iOS 真机上都实测跑通过。

商品详情页要「第一屏是视频，往后滑是图集」，看起来是小事：放个 `swiper`、里面塞 `video` 就完了。真做起来会遇到两件事——原生 `<video>` 层级总是压在弹层/浮层之上，以及视频和图片混在一条轮播里时，播放、暂停、复位全都不受控。

这篇用 DCloud 插件市场的 [video-player](https://ext.dcloud.net.cn/plugin?id=19654)（插件 ID `lius-DomVideoPlayer`，作者 `liusheng22`，也可 `npm i uniapp-video-player`）来解决第一件事，再自研一个手势轮播解决第二件事。

## 一、它解决什么问题

`<video>` 在 App 端默认是**原生控件**，层级永远高于 WebView 里的一切元素：弹层、toast、下拉菜单、遮罩——统统会被它盖住。

`DomVideoPlayer` 的思路是：在 renderjs 渲染层里用 `document.createElement('video')` 造一个 **DOM 视频**，把它放进普通 DOM 流里，于是它就和其他元素一样参与层级排序，弹层能正常盖住它。

代价是：这个 video 不在 uni 的组件树里，`uni.createVideoContext()` 拿不到它，控制只能通过组件的 `ref` 方法。

## 二、引入

**方式一：npm（推荐）**

```bash
npm i uniapp-video-player
```

```js
// 局部引入
import DomVideoPlayer from 'uniapp-video-player/components/dom-video-player/dom-video-player.vue'
```

**方式二：拷贝单个文件**

从插件市场下载后，把 `components/dom-video-player/dom-video-player.vue` 拷进 `components/` 目录。

**方式三：easycom**

组件名符合 `components/dom-video-player/dom-video-player.vue` 结构时，模板里直接写 `<dom-video-player>` 即可，无需 import。

## 三、先把组件单独跑起来

### 示例 1：最小可用

```vue
<template>
  <view class="wrap">
    <dom-video-player ref="player" :src="src" :poster="poster" />
  </view>
</template>

<script setup>
const src = 'https://example.com/demo.mp4'
const poster = 'https://example.com/poster.jpg'
</script>
```

### 示例 2：用 ref 控制播放

```vue
<template>
  <view>
    <dom-video-player ref="player" :src="src" :autoplay="false" />
    <button @click="play">播放</button>
    <button @click="pause">暂停</button>
    <button @click="toHead">回到开头</button>
  </view>
</template>

<script setup>
import { ref } from 'vue'
const player = ref(null)

const play = () => player.value?.play()
const pause = () => player.value?.pause()
const toHead = () => player.value?.toSeek(0, true)   // 第二参数 = 暂停
</script>
```

### 示例 3：带完整事件的播放器

```vue
<template>
  <view>
    <dom-video-player
      ref="player"
      :src="src"
      :poster="poster"
      :loop="false"
      @change="onChange"
      @play="onPlay"
      @pause="onPause"
      @ended="onEnded"
      @fullscreen="onFullscreen"
    />
  </view>
</template>

<script setup>
import { ref } from 'vue'
const player = ref(null)

const onChange = (e) => console.log('状态变化', e)
const onPlay = () => console.log('开始播放')
const onPause = () => console.log('暂停')
const onEnded = () => player.value?.toSeek(0, true)  // 播完回到首帧
const onFullscreen = (flag) => console.log('全屏', flag)
</script>
```

## 四、API 速查

### Props

| 属性 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `src` | String | — | 视频地址（不支持本地 `file://` 路径，需可访问的 http(s)） |
| `poster` | String | '' | 封面图 |
| `autoplay` | Boolean | false | 是否自动播放（移动端通常需静音才允许） |
| `loop` | Boolean | false | 是否循环 |
| `muted` | Boolean | false | 是否静音 |
| `controls` | Boolean | true | 是否显示原生控件 |
| `objectFit` | String | 'contain' | 画面填充方式，同 CSS `object-fit` |

### 事件

| 事件 | 参数 | 说明 |
| --- | --- | --- |
| `@play` | — | 开始播放 |
| `@pause` | — | 暂停 |
| `@ended` | — | 播放结束 |
| `@timeupdate` | 当前秒数 | 播放进度 |
| `@loadedmetadata` | 时长 | 元数据加载完成 |
| `@error` | 错误信息 | 播放出错（hls/flv、跨域等） |
| `@fullscreen` | Boolean | 全屏状态变化 |
| `@change` | 状态对象 | 任意状态变化汇总 |

### 方法（通过 ref 调用）

| 方法 | 参数 | 说明 |
| --- | --- | --- |
| `play()` | — | 播放 |
| `pause()` | — | 暂停 |
| `toSeek(time, pause?)` | 秒数、是否暂停 | 跳转到指定时间 |
| `fullScreen(flag)` | Boolean | 进入/退出全屏 |
| `remove()` | — | 销毁视频节点 |

## 五、几个必须知道的坑

1. **渲染层造的 video 没有 VideoContext**。`uni.createVideoContext('mainVideo')` 在这个组件上永远是空转——它不在 uni 组件树里。一切控制都走 `ref`。
2. **指令通道靠值变化触发，执行完必须 reset**。组件内部用 `:change` 属性传指令，如果连续两次发同一个指令，值没变化就不会触发。所以每次调用后要把指令字段置空，否则第二次 `pause()` 会「失灵」。
3. **`toSeek` 要延迟调用**。视频元数据没加载完就 seek 会无效，需要等 `@loadedmetadata` 或在 `nextTick` + 小延迟后调用。
4. **绑定顺序有讲究**。先设置好 `src` 再挂 ref / 发指令，否则指令可能落在还没创建的 DOM 上。
5. **首帧封面**：封面靠 `poster` 显示；如果希望视频暂停在某个画面，用「先 `play()` 再立即 `pause()`」，不要指望 `poster` 一直生效。这是预期行为，不是 bug。

## 六、实战：从单独播放到放进图集轮播

### 5.1 为什么不用原生 `swiper`

原生 `swiper` 会销毁重建非当前项，视频实例会被反复销毁，进度丢失；而且它默认只做左右翻页，和纵向页面滚动容易打架。这里自研 `CustomSwiper`：

- 用 `uni.createSelectorQuery()` 量出容器宽度，每项 `translateX(-index * width)` 位移；
- 拖动时关闭 transition，松手后按阈值（宽 / 4）决定翻页或回弹。

### 5.2 把视频放进轮播的四步操作

**第一步：数据里视频放第 0 项**

```js
const imageList = []
if (detail.video_url) imageList.push({ type: 'video', url: detail.video_url })
detail.img_ids.forEach((u) => imageList.push({ type: 'image', url: u }))
```

**第二步：模板里按 `index === 0` 分流**

```vue
<custom-swiper :current="current" @change="onSwipe">
  <view v-for="(item, index) in imageList" :key="index">
    <dom-video-player v-if="item.type === 'video'" ref="videoPlayer" :src="item.url" />
    <image v-else :src="item.url" mode="aspectFill" @click="preview(index)" />
  </view>
</custom-swiper>
```

保证**同一个时刻只有一个视频实例**——不要在每一项里都写 `v-if`，否则滑到图片页再滑回来，视频已经被重建了。

**第三步：轮播用 translateX，不销毁重建**

所有项始终挂载，只是位移；这样视频的 DOM 节点一直存在，`ref` 也一直有效。

**第四步：翻页时 pause / 复位**

```js
const onSwipe = (index) => {
  const player = videoPlayer.value?.[0] ?? videoPlayer.value
  player?.pause()
  if (index === 0) player?.toSeek(0, true)
  current.value = index
}
```

`toSeek(0, true)` 的第二个参数 `true` 表示跳转后保持暂停——回到第一屏时显示首帧，不会突然开始播放。

### 5.3 手势与交互要点

自研轮播要处理三种交互：**滑动**、**轻点**、**长按**。

- 记录 `touchstart` 的 `clientX/clientY`，移动时**判断主轴**：`|dx| > |dy|` 才进入横向拖动，否则交还给页面纵向滚动。没有这一步，纵向滚动会误触发翻页、图片会横向抖动。
- 松手判定：位移超过 `宽 / 4` 翻页，否则回弹。
- 轻点阈值 **18px** 以内且未长按，才算一次点击（打开预览）。
- **长按保存后松手要拦截**：设置 `longPressed` 标记，`touchend` 时直接 return，否则「保存 loading」和「预览弹层」会同时弹出。

### 5.4 已知四个问题

| 问题 | 现象 | 对应修法 |
| --- | --- | --- |
| `uni.createVideoContext` 空转 | `play/pause/seek` 无反应 | 走 `ref`（第 5 步四要素之外的铁律） |
| `autoPlay` 是死参数 | 组件声明了但从未实现 | 显式 `play()` + 静音策略 |
| 无方向锁 | 纵向滚动误翻页 | 6.3 第一条 |
| 长按与轻点撞车 | 两个浮层同时弹 | 6.3 第四条 |

**就是第四步**——翻页时统一 `pause()` 并复位，能顺带兜住「滑到图片页视频还在后台播放」「轮播切走了进度还在走」这类问题。再补一个 `onHide` 里 `pause()`，切后台/切页面也不会漏。

## 七、小结

把视频放进图片轮播，本质是四步：**视频放第 0 项 → `index===0` 分流保单一实例 → translateX 不销毁重建 → 翻页时 ref 控制 pause + 复位**。

组件这边记住三条：DOM video 没有 VideoContext，一切靠 ref；指令通道靠值变化，执行完必须 reset；`toSeek` 要等元数据就绪。

Android 与 iOS 真机均已验证：弹层能正常盖住视频、翻页不残留播放、回到首屏显示的是封面帧。
