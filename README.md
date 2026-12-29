# 圆通山 · 昆明动物园 1:1 漫游

[观看 30 秒实测版演示视频](previews/yuantong-tour.mp4)　·　[空间资料、配准与误差说明](research/README.md)

![圆通山 1:1 OSM 园界、103 条真实步道、等高线与 45 处校正点位图（网格间距 100 米）](previews/map.png)

项目基于 **OpenStreetMap 实测园界与路网**、**AWS Terrarium z=15 高程数据（DEM）** 与 **45 处 2022 年历史点位（GCJ-02 → WGS-84 逆向纠偏）** 搭建 1:1 米制坐标的圆通山 / 昆明动物园 Three.js 三维漫游场景。沿真实步道串联 **11 个跳转站**，猴山已按实测双轮廓放回园内真实位置。

## 运行与操作

使用 Node 22.12+，执行 `npm ci` 和 `npm run dev`。生产版通过 `npm run build` 生成到 `dist/`。原始二维版保存在 `public/classic.html`（运行时路径 `/classic.html`）。浏览器测试执行 `npm test`（自动探测 `/usr/bin/chromium` 或 `/usr/bin/google-chrome`，也可通过 `CHROME` 指定；设置 `SHOTS` 为目录可导出全站截图）。

- **11 个实测站点**：支持园区导览图点击、列表跳转或 URL Hash 直达：`#east`（东门正门）、`#pond`（水禽池）、`#monkey`（猴山双轮廓）、`#sakura`（圆通花潮）、`#memorial`（滇西抗战纪念碑）、`#hill`（圆通山石牌坊与螺峰阁）、`#wheel`（42 m 高空游览车与飓风飞椅）、`#tomb`（唐继尧墓）、`#elephant`（亚洲象馆）、`#rhino`（犀牛馆）、`#gate`（北门樱花长阶）。
- **猴山实测俯瞰**：在猴山站点击「俯瞰猴山」，从正上方核对 `way/1137593421` 挡墙（约 44.8×24.9 m / 833 ㎡）、`way/1254790749` 岩体（约 37.6×17.9 m / 485 ㎡）及隔离沟（3.2–3.8 m，中位 3.6 m）。
- **可游玩游乐设施**：在游乐园站点击「乘坐摩天轮」（42 m 高空游览车，28 座 / 容量 112 人，登舱直接升空远眺全园）或「乘坐飓风飞椅」（倾斜旋转离心飞椅第一人称体验），均支持加速、拖动环顾及 `Esc` 下车。
- **测距与定位**：展开「测距与定位」，点击地图任意两个绿点或使用下拉菜单计算校正后的直线距离；点击「在步道上查看终点方向」跳转至最近主游线机位并显示方向标。
- **漫游与沉浸**：上下拖动、滚轮或上下方向键沿真实 OSM 环线（约 2.60 km）移动，左右拖动或左右键环顾；点击「沉浸」收起界面抬头赏花，`Esc` 退出；「环境音」默认关闭，开启后播放林间环境音与脚步声。
- **画质分档**：实体显卡默认高清档（更远视距、最高 2× DPR、实时阴影）；软件渲染默认标准档（分段阴影更新与实例裁剪）。

## 已 1:1 实测还原 vs 程序化重建

| 类别 | 1:1 实测数据来源 | 当前还原状态 |
| --- | --- | --- |
| 园界与面积 | OSM `way/35842505`（约 971×653 m，24.52 ha） | 实测还原，导览图与 3D 地形共用坐标 |
| 地形高程 | AWS Terrarium z=15 DEM（园内 1895.9–1929.7 m） | 真实 33.8 m 起伏，关键建筑/水域/猴山台地平滑找平 |
| 道路与长阶 | OSM 园内 103 条步道（含北门双侧 104 m 石阶） | 全部合批铺设，18 处台阶生成 3D 石阶与护栏 |
| 猴山 | OSM 双轮廓 `way/1137593421` + `way/1254790749` | 已放回园内真实位置，含 3.4 m 沉降沟与 14 只动态猕猴 |
| 主要展区 | 大象馆 3237 ㎡ + 西展区 470 ㎡、犀牛馆 1316 ㎡、长颈鹿馆 1307 ㎡、猛兽区、水禽池 1349 ㎡、鸟园、熊猫馆 | 严格按实测多边形围栏与场地铺设 |
| 游乐设施与文物 | 42 m 高空游览车、飓风飞椅、旋转木马、唐继尧墓（直径 20.2 m / 高 5.8 m）、三座石牌坊（6.5 m）、抗战/缅甸纪念碑、8 座亭阁、明城墙残段 | 实测坐标与主要尺寸，建筑立面与装饰细节为程序化重建 |
| 植被、纹理与动物 | 「圆通樱潮」200×100 m 赏花带与森林分布范围 | 云南樱花/垂丝海棠/常绿林为程序化分布，动物数量/动作/无互动为模拟 |

## 复现数据编译、检查与演示视频

- `node scripts/build-park-data.mjs`：从 `survey/osm-park.json`（或 `/tmp/osm_kunming.json`）与 AWS Terrarium z=15 切片重新生成 `dem-data.js` 和 `park-data.js`（纯 Node.js 零额外依赖）。
- `npm run survey`：通过 Overpass（支持 `maps.mail.ru` 镜像回退）采集最新 OSM 数据至 `survey/kunming.geojson`。
- `npm run check-map`：校验 45/45 校正点位落入园界、缅甸战役纪念碑残差 `< 3 m`、猴山实测尺寸、DEM 高程范围及 11 站主游线零穿入展区。
- `npm run film`：使用 Chrome/Chromium、FFmpeg（需 `minterpolate` 与 `libx264`）与思源黑/宋体生成 30 秒 1280×720（25 fps, H.264/AAC）阶段演示 `previews/yuantong-tour.mp4` 及静态导览图 `previews/map.png`。

## 致谢与版权

- 地理要素与路网数据：© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)（ODbL 1.0）。
- 高程数据：AWS Open Data Terrain Tiles（Terrarium z=15）。
- 贴图与环境音：[Poly Haven 扫描材质](public/surfaces/CREDITS.md)、[EZ-Tree 纹理与环境音](public/forest/CREDITS.md)。
- 历史点位存档与实拍视觉参考详见 [research/README.md](research/README.md)。
