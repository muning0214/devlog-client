# 图片来源

`landscape.png` 为本次重构生成的原创山水插画源文件，未使用 POETIZE 的图片素材。
`landscape.webp` 是页面实际使用的压缩版本（约 309 KB）。

管理员可在「站点设置」上传自定义首屏图片；文章可分别上传自己的封面。
重新压缩源图：在工作区根目录运行 `node tools/optimize-hero.cjs`，需要 Playwright Chromium；自定义浏览器位置可设置 `PLAYWRIGHT_CHROMIUM_EXECUTABLE`。
