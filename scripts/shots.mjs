// One timeline keeps WebGL sampling, title cards and frame counts in sync.
export const clips = [
  ['east', 2.5, '东门广场', '从临街门楼出发，沿步道走向检票处'],
  ['sakura', 2.5, '圆通花潮', '云南樱花与垂丝海棠'],
  [
    'monkey',
    4,
    '猴山',
    '挡墙内约 833 平方米　·　山石与攀爬设施参照实拍建模',
  ],
  ['macaques', 2.5, '猕猴', '从观景台望向红褐色岩壁'],
  ['elephant', 3, '亚洲象', '成年象与幼象　·　象舍彩绘参照园内照片'],
  ['lion', 2, '非洲狮', '沿北侧步道观察猛兽展区'],
  ['tiger', 2.5, '白虎', '通过望远镜观察斑纹和呼吸'],
  ['rhino', 2.5, '犀牛', '石坡下休息的犀牛'],
  ['giraffe', 3, '长颈鹿馆', '日落时分　·　沿围栏向林间眺望'],
]
export const sourceFPS = Number(process.env.FPS || 4)
