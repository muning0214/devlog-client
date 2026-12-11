# 图片来源

## 阅读首页海景封面

`reading-sea.webp` 对应用户指定的 POETIZE 阅读首页参考图。
原图位于 [POETIZE 公开图库](https://file.poetize.cn/randomCover/Sara11712577250984979.jpg)，
由其公开站点配置 `randomCover` 提供，尺寸为 3840 × 2160。
这里只将原图转为浏览器使用的 WebP（750,662 字节，质量 0.87），没有重新绘制。
作品权利归原作者所有；此来源与本站自己生成的插画区分记录。
网页使用本地文件，运行时无需向原站请求图片。

## 首页黄昏插画

`portal-dusk.png` 是使用内置 image_gen 工具生成的原创插画源文件，
`portal-dusk.webp` 是首页使用的压缩版（约 305 KiB）。
没有复制 POETIZE 的人物、字体、背景素材或截图。

生成提示（2026-12-11，built-in 模式）：

```text
Use case: illustration-story. Asset type: widescreen 16:9 background wallpaper for a personal blog start page, full-bleed desktop illustration, preferably 1920x1080. Primary request: create an original cozy hand-drawn animated-film style dusk city scene. A young adult woman in a muted terracotta hooded jacket and a ginger cat relax on a balcony overlooking tiled rooftops; she holds a cup of tea, enjoying the evening. Place the woman and cat toward the lower-left and left half, leaving the upper-middle and right half mostly a beautiful lavender, pink and indigo cloud-filled sky for a small white clock and search bar. Strong clean dark ink outlines, flat cel shading, expressive but understated faces, rich illustrated detail, warm orange-pink rim light, purple dusk sky. A few distant warm windows and roof silhouettes along the bottom. Wallpaper only: absolutely no text, typography, website UI, clock, buttons, search bar, logos or watermark. No falling petals baked into the artwork; those are rendered separately in code. This is a new original illustration; do not reproduce an existing anime character or exact composition.
```

压缩命令：`node tools/optimize-hero.cjs public/images/portal-dusk.png`。
代码生成图层和设置开关与该背景素材分离，可独立关闭。

## 山水插画

`landscape.png` 为本次重构生成的原创山水插画源文件，未使用 POETIZE 的图片素材。
`landscape.webp` 是页面实际使用的压缩版本（约 309 KB）。

管理员可在「站点设置」上传自定义首屏图片；文章可分别上传自己的封面。
重新压缩源图：在工作区根目录运行 `node tools/optimize-hero.cjs`，需要 Playwright Chromium；自定义浏览器位置可设置 `PLAYWRIGHT_CHROMIUM_EXECUTABLE`。
