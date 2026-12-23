# 圆通山 · 春日漫游

[观看 26 秒阶段演示](previews/yuantong-tour.mp4)　·　[空间资料与误差](research/README.md)

![圆通山 45 处历史设施记录和模拟游线，网格间距为 100 米](previews/map.png)

项目用 45 处 2022 年设施记录校准圆通山的相对位置。导览地图与三维场景共用米制坐标。沿线有 9 个跳转站，另有 1 个独立的猴山比例研究模型。

**真实园界、路网、高程和展区轮廓仍待核实。** 约 2.26 公里是模拟环线长度，不用于现场导航。猴山未定位，岛径 36 米和沟宽 4 米均为建模假设。

## 运行

使用 Node 22.12+，执行 `npm ci` 和 `npm run dev`。生产版通过 `npm run build` 生成，使用静态 HTTP 服务托管 dist。原始二维版保存在 `public/classic.html`，运行时路径为 `/classic.html`。浏览器测试用 `npm test`，默认 Chromium 路径为 /usr/bin/chromium，可通过 CHROME 环境变量指定。设置 SHOTS 为已有目录可保存逐站截图。测试按需推进动画帧，不测帧率。

- 点击园区导览中的编号或名称跳转。链接末尾支持 #sakura、#crabapple、#east、#memorial、#hill、#wheel、#elephant、#gate、#rhino。#monkey 只打开独立研究模型。
- 展开「测距与定位」，依次点击地图绿点或选择下拉菜单的起点和终点。点击「在步道上查看终点方向」会转到最近的步道机位。标记表示历史位置，并非所有设施都已建模。
- 在猴山点击「俯瞰岛体」核对模型尺寸。点击「回到观景台」恢复斜视视角。
- 环境音默认关闭。开启后会播放通用林间鸟鸣与合成脚步声。
- 上下拖动、滚轮或上下键沿路移动。左右拖动或左右键环视。自动游会跟随环线并转向景点。
- 点「沉浸」收起界面，拖动可俯仰和环视，滚轮或上下方向键仍可沿路走。点「退出沉浸」或按 Esc 恢复。
- 在摩天轮站点击乘坐，可加速、环视、下车。Esc 可退出。该设施是模拟体验，未确认现址和运营情况。
- 高清档按帧更新阴影，支持更远的视距及最高 2 倍像素比。软件渲染默认标准档，阴影分段更新。软件渲染可能明显卡顿，实体显卡性能待实测。

## 复现空间检查和演示

`npm run check-map` 只检查本地几何关系，`npm test` 还会验证地理数据转换、十个场景、测距、定位、沉浸视角与摩天轮操作。检查内容详见[空间资料与误差](research/README.md)。

`npm run film` 使用 Chromium、FFmpeg（需要 minterpolate 和 libx264）及思源黑体、思源宋体生成演示，保存为 `previews/yuantong-tour.mp4`。默认将临时帧写入 `/tmp/yt-film`。可用 FRAMES 指定目录，用 CHROME 指定浏览器路径。录制相机只在专用开发服务器注入。

| 时间 | 内容 |
| --- | --- |
| 00–05 秒 | 带 100 米比例尺的历史设施分布图 |
| 05–12 秒 | 圆通花潮、圆通山石牌坊 |
| 12–21 秒 | 大象馆、高空观览车、犀牛馆 |
| 21–26 秒 | 猴山比例研究，从高处下降到观景台方向 |

这版在软件渲染环境下用 960 × 540、每秒 5 帧采集三维画面，各段分别做运动补帧和放大，输出 1280 × 720、25 fps、H.264/AAC。演示的播放帧率不代表实时性能。枝叶和护栏等细小物体在补帧时可能有局部重影。

## 地图依据与误差

[昆明地点表](https://github.com/Joshua-sung/cwmaps/blob/b1e5c870d12b1a621ba86b19e272f229a7f82c3b/China/Kunming_combined_places.csv) 中第 192 项圆通山为 102.711621、25.052691，Dianxi Compaign Monument Relics 为 102.71128、25.05334。按同源坐标差折算，纪念碑在参考原点西约 34 米、北约 72 米。绿色标号表示景点有坐标参考，镜头位于观赏位置。此表的东北门点偏西北，未直接采用。坐标系未确认，不能直接与 WGS84 叠加。

[昆明旅行资料](https://github.com/YifanLiu2/ROEGEN-RecSys-24-EQR/blob/80397afd03e1a630f50e730219f11a5814a30536/data/Traveldest/corpus/cities/Kunming.txt) 记载了北入口、东南侧圆通山公交站、南侧圆通寺及樱花、垂丝海棠。[昆明文物清单](https://github.com/szqq0512/szqq0512.github.io/blob/d3002bf352f83ce95f499234c64e5ea3ea129cba/旅游/中国各地旅游资源/西南地区/云南省/昆明市.md) 列有圆通山石牌坊和滇西抗战阵亡将士纪念碑遗址。造型均为美术示意。

[园方通报转载](https://github.com/nuz007/qqnews/blob/4299fdae51a7486005f046e03b6cb9cfe2c8f82f/2024-01-27/昆明动物园：决定立即采用诱捕方式将猫移出猴山.md) 和 [历史报道](https://github.com/nuz007/qqnews/blob/4299fdae51a7486005f046e03b6cb9cfe2c8f82f/2024-01-28/“猫猴共处”风波中的昆明动物园：曾有女童与老虎合影被咬死.md) 分别提及猴山和大象馆。动物数量、动作和展区位置均为模拟。

## 进一步校准

park.js 以米为单位，X 向东、Z 向南。stops 中 x、z 是镜头停靠点，look 是注视点。via 为游线控制点，height 为程序坡面。红色站点、全部道路和地形尚未实测，导览图和场景共用同一条曲线。

可访问 Overpass 时运行 `npm run survey`，或使用 `npm run survey -- 文件.json` 导入 Overpass 的 out geom JSON，输出 survey/kunming.geojson。当前环境拒绝访问地图站点，仅用测试样本验证转换。数据来自 [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，遵循 ODbL。查询包含园外邻近要素，关系按成员拆分，需在 GIS 中核对拼接、筛选园内步道、统一坐标系后再修改 park.js。采集文件不会自动覆盖场景。精确还原还需要园区导览图、地形高程、展馆轮廓和现场照片。

## 实拍建模参考

- [lI-MF 的圆通山动物园摄影条目](https://github.com/lI-MF/Space-s1/blob/fc7a694573cc2aae9c33686ec199e3bace9ca441/src/views/Photography/Photography.vue) 和[枝头近照](https://github.com/lI-MF/Space-s1/blob/fc7a694573cc2aae9c33686ec199e3bace9ca441/src/assets/imgage/ying_hua.jpg)。参照深色分枝、浅色重瓣花、深红花苞与零星幼叶生成枝簇。花色随路段变化。
- [DF-Master 的昆明游记](https://github.com/DF-Master/yidablog/blob/ca7fab15fe229bd189c617f1df2a9ae227adb1d7/source/_posts/2026KUNMING.md) 和[动物园照片](https://github.com/DF-Master/yidapicbed/blob/main/2026/2026KUNMING/2026KUNMING03.jpg)。参照卧犀的体态、双角、沙地及双横杆围栏建模。新增站点为模拟观察位置。
- 照片只作视觉参考。模型由代码生成。使用 [Poly Haven 扫描材质](public/surfaces/CREDITS.md)、[EZ-Tree 纹理和环境音](public/forest/CREDITS.md) 以及生成的花枝贴图，没有把参考照片打包进项目。两张照片只覆盖局部，步道铺装、建筑造型、植被布局及其他动物细节均为推定。
