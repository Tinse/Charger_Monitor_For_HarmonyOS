# 充电不愁 · HarmonyOS 7

当前内测发布 **v1.9.3-beta.6**，新增全校地图桩位标定，统一 14 个充电区的色块与汇总显示，并增加位置存疑列表。[下载内测 HAP](https://github.com/Tinse/Charger_Monitor_For_HarmonyOS/releases/tag/v1.9.3-beta.6)。本次直接发布已验证的 HAP，包内 versionName 仍为 `1.9.3-beta.1`、versionCode 为 `1009003`。正式版仍为 [v1.9.2](https://github.com/Tinse/Charger_Monitor_For_HarmonyOS/releases/tag/v1.9.2)。

本次更新：在「设置 → 地图」增加「实时定位」开关，默认关闭，保存开启或关闭的选择。已有系统定位授权也不会自动开启；关闭后停止地图的位置与方向监听，隐藏我的位置和精度圈，保留找桩标记及地图操作。读取设置失败时保持关闭并支持重试。

面向电子科技大学充电场景的原生 ArkTS / ArkUI 应用。查看充电站插座状态、寻找附近站点、保存常用站点组合，并浏览内置校园地图。

**当前开发基线：HarmonyOS 7，API 26.0.0 Release。编译、目标和最低兼容 API 均为 `26.0.0`，不再支持 HarmonyOS 6 / API 22。**

### v1.9.3-beta.6：全校地图对齐

本轮新增标定 34 站，累计对齐 75 站、300 根双插座桩，涵盖 14 个充电区。新增区域沿用商业街和主楼 C 区的双色插座块、彩色统计数量、半透明背景及竖向三色比例条，全部随图片缩放和平移；汇总框在白线框内避开绿色桩线。

无法可靠对应的 52 站保留为“位置存疑”，通过地图顶部按钮查看实时插座状态；不再绘制到地图上的临时示意矩阵。接口目录动态变化，以上数量为本次实测。已完成 API 26 模拟器逐区截图复查及原图配准，新增 136 根双插座桩全部通过绘制贴合检查。[标定依据、验证结果与存疑清单](docs/map-extended-calibration.md)。

### v1.9.3-beta.5：图内汇总、全校色块与双列监控

充电区汇总改为固定在原图坐标上的统计标注，取消区域名称，以半透明深色背景承托大号空闲、占用、故障等状态数量，右侧竖向三色条按已确认数量分段。位置、尺寸和字号随图片一起缩放、平移，不再作为屏幕上自动避让的浮动卡片。可识别区域的统计放在建筑白线框内的空余位置，避开原图绿色充电线条；点击仍可进入区域与逐站插座列表。已在 API 26 模拟器复查统计背景、三位数完整显示及竖向比例。

全校模式为接口返回的插座逐一绘制状态色块：已核对桩位继续覆盖原图编号，暂不能核对具体编号的站点显示在「区内示意」或「位置待核对 · 状态示意」中，包含站号及逐插座状态。后者是状态示意，不代表充电桩的实际地理位置；可点「待定位示意」快速查看。两类色块都随图缩放，并统一使用设置中的透明度。

「设置 → 地图 → 刷新间隔」可选择 5、10、15、30 或 60 秒，默认 15 秒并持久化。该选项只控制地图刷新，监控页现有刷新策略不变；地图有效期为 `max(30秒, 2×刷新间隔)`，失败或超期的状态变灰。更新过程中继续显示逐站进度，不叠加启动多轮请求，也不自动查询功率、费用、时长。

监控页搜索旁增加「单列 / 双列」切换，默认保持单列。双列紧凑模式将站点卡片排成两列，缩小卡片头及插座行间距，详情徽章可换行；站点信息、更多菜单、失败重试、双击空闲插座找桩和下拉刷新继续可用。布局选择独立保存，重启后恢复。

以下版本章节保留当时发布行为；本轮发布的模拟器验收记录见[功能审查报告](docs/function-audit.md)。

v1.9.3-beta.3 新增：地图可显示当前配置中商业街与主楼 C 区的插座状态色块。每根双插座桩的色块分为左右两半，按桩号方向分别表示奇数、偶数插座；绿为空闲、红为占用、黄为故障，未确认或过期为灰色。在「设置 → 地图 → 状态色块透明度」调整 0–100%，默认 45%；100% 隐藏色块。地图可见时每 15 秒更新基础状态，提供逐站进度和手动刷新，不查询功率、费用或时长。

v1.9.3-beta.3 界面优化：地图顶部两个提示框改为半透明背景，首框单行时高 46vp，第二框按首框实测高度保持 8vp 间距。地图浮层的薄背景模糊跟随「沉浸光感」开关；Toggle、Slider、菜单和站点信息面板接入原生沉浸材质，先检查系统能力，不支持时回退。应用自定义卡片与弹窗统一为 16vp 圆角、控件 12vp、小徽章 8vp，系统胶囊形状保留。

### v1.9.3-beta.4：充电区汇总与发疯模式

普通地图按当前配置中的站点生成充电区汇总，地图标签显示区域名称与已确认的空闲数量；点击区域可查看空闲、占用、故障、未确认插座和确认站数，并逐站查看插座状态。「区域」列表保留所有区域，包括暂未标定位置或当前视口放不下的区域。未获取或过期数据不会计为空闲，没有历史数据的站点也不会推测插座总数。

快速连续点击底部「地图」10 次可进入「发疯模式」：相邻点击间隔不超过 700 毫秒，整组点击在 5 秒内完成；点击其他页签或进入后台会清空未完成的计数。该模式动态分页获取清水河校区站点目录，2026-12-06 接口实测为 127 站、26 个区域，数量随接口变化，不固定为这些数值。目录缓存 10 分钟，手动刷新会重新查询；该已发布版本的基础状态每 15 秒更新；当前工作区改为设置中的可选间隔。查询沿用最多四路站点请求，不查询功率、费用或时长，也不修改已保存配置。点击退出或从监控页找桩可恢复普通地图。

全校区域标签使用图中可识别建筑的示意锚点，不代表精确充电桩坐标；位置未标定的区域仍可在完整列表中查看。该已发布版本的精确插座色块仅覆盖商业街与主楼 C 区共 22 站；当前工作区已扩充点位，其余站点通过位置存疑列表查看。本轮 Release 构建和相关逻辑测试已通过，已完成 API 26 模拟器连点触发、区域与插座列表、退出恢复和深浅色显示复查。

## 核心功能

| 页面 | 功能 | 实现入口 |
| --- | --- | --- |
| 监控 | 默认查看空闲、占用、故障；点击按钮才查询功率、费用、时长并显示进度。支持搜索、配置顺序及详情排序；工作区新增可保存的双列紧凑布局 | [ChargerMonitorUI.ets](entry/src/main/ets/pages/components/ChargerMonitorUI.ets) |
| 配置 | 监控页切换配置；配置内按显示名称、原站名或 ID 搜索。默认和自定义配置都支持逐站添加、改别名、替换和移除，默认配置可另存为副本 | [ConfigDetailUI.ets](entry/src/main/ets/pages/components/ConfigDetailUI.ets)、[ConfigStationUI.ets](entry/src/main/ets/pages/components/ConfigStationUI.ets)、[StationPickerUI.ets](entry/src/main/ets/pages/components/StationPickerUI.ets)、[ConfigService.ets](entry/src/main/ets/pages/services/ConfigService.ets) |
| 地图 | 商业街配置默认放大至商业街；双击已确认空闲插座跳转并闪烁标记所在充电桩；双指缩放、单指拖动和复位（50%～1000%）；工作区图内汇总和全校状态色块随图变换，地图刷新间隔可调 | [MapViewerUI.ets](entry/src/main/ets/pages/components/MapViewerUI.ets) |
| 外观 | 跟随系统 / 深色 / 浅色，主题设置保存在本地；底部 HDS 浮动导航栏，支持切换沉浸材质效果 | [Index.ets](entry/src/main/ets/pages/Index.ets)、[ThemeManager.ets](entry/src/main/ets/pages/theme/ThemeManager.ets) |

### 当前源码中的站点管理

下一阶段的配置管理、站点自定义、监控缓存策略与验收条件见[功能设计方案](docs/feature-design.md)。

首次启动包含主楼 C 区（3 站）和商业街（19 站）。从设置点配置名，或在监控点「管理配置」，即可管理这套配置中的站点。[校园站点 ID、名称与坐标](docs/stations.md)

| 操作 | 使用方式与结果 |
| --- | --- |
| 查找 | 在配置详情输入显示名、原站名或站点 ID，可在离线时查阅已保存的站点。点一行进入单站详情。 |
| 添加 | 点「添加站点」，搜索名称、地址或 ID，可按关键词批量选择。已加入的站点有标记，跨关键词选择可以一起保存。 |
| 修改 | 在单站详情编辑别名、备注、暂停状态。支持上下移、替换；替换可选择保留备注，保留别名和顺序。 |
| 移除 | 单站确认移除或跨筛选批量移除。其他配置保留。移除最后一站后保留空配置，可再次添加。 |
| 管理整套配置 | 在配置详情使用「更多」进行整套操作。任意配置均可独立复制，自定义配置可改名。删除确认显示接替监控的配置。设置支持配置与成员搜索。 |

站点 ID 用于查询真实插座。别名、成员和替换操作只作用于当前配置，修改当前监控配置后，监控页同步更新。可以先按名称创建空配置。在空配置的监控页点击「添加站点」，即可继续为这套配置选站。选站器内置 22 个校园站点，联网后还可选择附近查询的结果。恢复默认配置会补回已删除的预设，保留其他配置中已编辑的站点和别名。

首次读取配置出错时，监控页提供「重新读取配置」。设置页会保留最近一次成功读出的列表。存储格式损坏时会阻止写入，避免用默认配置覆盖个人配置。

地图使用内置校园图片。商业街配置打开地图时默认放大至 320%；双击监控页已确认空闲插座，自动切换到地图并以 500% 放大定位，橙色高亮环每 650 毫秒闪烁。按原图白色编号标出该插座所在的物理桩（1/2、3/4、5/6、7/8 各为一对），覆盖已标定站点（包含默认 22 站的 88 根桩），未核对的站点在位置存疑列表中查看状态。拖动后可点击「找桩」回到目标，复位可查看全图。站点改名不影响定位，未标定的自定义站点会提示暂无位置。[地图点位标定](docs/map-locations.md)。双指缩放以两指中心为焦点，放大后可单指拖动到地图边缘，点击复位可恢复到居中的 100% 视图。

v1.9.3-beta.1 内测实时位置功能：在地图点击「我的位置」授权后，可显示蓝色位置标记和定位精度圈，并跟随位置变化居中。存在可靠罗盘数据时显示设备朝向，否则使用可靠移动方向；方向不可用时显示圆点。缩放、拖动会暂停自动居中，点击「我的位置」恢复跟随。定位只在地图可见且应用处于前台时订阅，不记录轨迹。校外位置会显示超出地图范围，定位关闭、权限不足或数据过期均有明确提示。已完成 API 26 模拟器验证，现场 GPS 精度和真机罗盘校准仍待内测反馈。

定位采用 WGS84 与校园图片的独立地理配准，避免充电接口错位坐标的影响；原有商业街默认视图和充电桩闪烁标记继续保留。蓝色箭头和橙色桩点保持固定显示尺寸，中心随地图变换；精度圈按实际米数随图缩放。[配准依据和模拟器验证点](docs/map-georeference.md)。

## 软件架构

工程采用 Stage 模型，只有一个 `entry` 模块和一个 `EntryAbility`。主页面和地图沿用 ArkUI 状态管理 V1；监控页、设置首页、配置详情、站点详情、站点选择页、搜索栏和分段控件使用 V2（`@ComponentV2`、`@Local`、`@Param`、`@Event`），明确输入、局部状态和事件契约。没有 WebView、应用自建后端或第三方运行时依赖。

```mermaid
flowchart TD
    Ability[EntryAbility<br/>生命周期、Context、窗口] --> Root[Index / MainApp<br/>三页签、主题、共享配置]
    Root --> Monitor[ChargerMonitorUI]
    Root --> Settings[SettingsUI]
    Settings -->|配置详情 / 增加配置| Nav[Navigation / NavDestination]
    Monitor -->|管理配置| Nav
    Nav --> Detail[ConfigDetailUI]
    Detail -->|添加 / 复制| Picker[StationPickerUI]
    Detail --> Station[ConfigStationUI]
    Station -->|替换站点| Picker
    Station --> Config
    Nav --> Picker
    Root --> Map[MapViewerUI<br/>本地地图图片]
    Monitor --> Config[ConfigService<br/>配置变更通知]
    Picker --> Config
    Detail --> Config
    Config --> Store[ConfigManager]
    Store --> Prefs[ArkData Preferences]
    Monitor --> Stations[StationService]
    Picker --> Stations
    Stations --> Cache[DataCache<br/>进程内缓存]
    Stations --> API[ChargerApi<br/>HTTP 接口适配]
    API --> Location[LocationService<br/>权限、系统定位、回退]
    API --> Remote[充电站服务]
    Root --> Theme[ThemeManager]
    Theme --> Prefs
```

### 数据流与职责

1. **启动**：`EntryAbility` 注入 `ApplicationContext`，初始化配置存储、共享主题状态和主窗口，再加载 `pages/Index`。配置初始化使用共享 Promise，页面读取会等待初始化完成，不依赖已废弃的全局 `getContext()`。
2. **站点监控**按真实站点 ID 复用缓存，使用当前配置的别名展示。冷启动和刷新时显示「已处理 N/M 站」。缓存命中立即回显，其余站使用最多 4 路站点查询，每返回一站便更新卡片和插座统计。查询失败也计入已处理数，成功数单独展示。刷新期间仍能浏览原卡片，未确认的站标为上次记录，顶部数字只统计仍在确认有效期内的站。
3. **附近站点**：`StationService` 检查附近列表缓存；由用户选择位置来源；校园位置直接查询，设备位置委托 `LocationService` 处理定位能力、系统开关和授权，然后使用坐标查询并计算直线距离。此处是直线距离，不是步行或骑行距离。
4. `ConfigManager` 按顺序完成配置的读取、修改和写入。写盘失败时会尝试恢复写入前的值，回滚也失败时提示重新打开应用核对。配置变化后，`ConfigService` 使用一致的当前配置快照通知页面，单个监听回调异常不会阻止其余回调。
5. **界面派生状态**：监控列表的过滤、排序由 V2 `@Monitor` 更新；主题由 `ThemeManager` 映射颜色并保存偏好，窗口状态通过 `AppStateKeys` 共享。

### 刷新、缓存与资源释放

- 基础状态最多并发 4 站，返回一站即展示一站。仅在前台监控可见时，每站成功后 15 秒启动复查；30 秒后退出已确认汇总，10 分钟后隐藏旧数值。
- 统计显示「已确认 X/Y 站」，搜索不改变统计范围。失败、离线与冷启动磁盘快照以历史状态展示；未知数值为「—」。基础状态时间不被缓存命中或详情响应改写。
- 普通刷新只获取基础状态。点击「获取占用信息」后查询整套配置当时已确认的占用插座，详情并发上限 2。以弹窗显示处理进度、成功/失败/状态变化及等待时间，可收起、停止或仅重试失败项；完成结果由用户关闭。手动基础刷新也通过弹窗显示进度，自动刷新不弹窗。滚动、展开、排序均不发起详情查询。
- 基础刷新保留仍处于占用状态的已获取详情，并显示其独立获取时间；变为空闲、故障或记录过期后移除。未完成的旧轮次详情回包仍丢弃。功率统一为 W；缺失字段为未知，零值仍显示；按详情排序时未知排末尾，同值按配置顺序。
- 每站合并在途请求；按钮、下拉与失败重试共用 3 秒冷却。临时故障按 15、30、60 秒自动退避，手动可提前重试；接口明确提供的限流期限始终遵守。
- 独立 Preferences 最多保留 128 个仍被配置引用的基础快照。只落盘插座状态和获取时间，费用、时长与设备位置不随快照保存。配置损坏不被默默覆盖，快照损坏不阻止配置使用。
- 进入选站器先显示本地校园目录，离线可勾选保存。点击「查找附近」后明确选择校园位置或设备位置；附近列表按位置来源独立缓存 60 秒。重新定位不清除监控快照。
- 备注、别名、暂停和顺序按配置独立保存。暂停站保留在配置中并退出查询和汇总；全部暂停有管理入口。配置与选站搜索支持名称、原名、ID，配置成员还支持备注。
- HTTP 实例在 `finally` 中销毁；组件离开后停止排队与轮询并隔离迟到响应。监控使用虚拟列表，统计与排序结果按数据变化更新，倒计时不重新遍历插座。

完整的交互规则与时效边界见[功能设计](docs/feature-design.md)，已执行的验证见[功能审查](docs/function-audit.md)。

## 目录

```text
AppScope/                         应用标识、名称
entry/src/main/
├── ets/
│   ├── entryability/             应用入口与窗口管理
│   └── pages/
│       ├── Index.ets             主界面和 HDS 页签
│       ├── ChargerModels.ets     插座、站点、配置等类型
│       ├── ApiConfig.ets         API 地址、坐标和时间参数
│       ├── ConfigManager.ets     Preferences 配置读写
│       ├── PresetConfigs.ets     已核对的两套校园预设
│       ├── AppState.ets          共享状态键
│       ├── api/                  充电站 HTTP 接口
│       ├── services/             配置、站点、定位服务
│       ├── components/           三个页面及实际使用的 UI 组件
│       ├── theme/                主题颜色和持久化
│       └── utils/                缓存、距离计算、错误提示
├── resources/                    地图、图标、字符串、路由
└── module.json5                  Ability、设备类型和权限
build-profile.json5               API 与产品构建配置
hvigor/hvigor-config.json5         Hvigor 开发态版本
oh-package.json5                  包配置（无外部依赖）
scripts/test-core.cjs              使用 SDK 编译器的配置与选择回归
scripts/test-station-picker.cjs    添加、替换、复制及离线选站回归
scripts/test-refresh.cjs           分层请求、并发、时效、持久化与故障回归
scripts/test-monitor.cjs           覆盖率、排序、暂停、历史与详情隔离回归
scripts/test-network.cjs           网络监听、旧响应及注销竞态回归
docs/function-audit.md             按钮与操作审查、验证状态及待办
```

## 开发环境与运行

| 项目 | 要求 |
| --- | --- |
| 系统版本 | HarmonyOS 7 / API 26.0.0 及以上 |
| SDK | HarmonyOS SDK 26.0.0 Release；本机验证的组件版本为 `26.0.0.105` |
| IDE | 配套的 DevEco Studio 26.0.0 Release |
| Node.js | DevEco 工具链使用配套 Node 24.14.1；DevEco CLI 要求 Node 22 及以上 |
| 设备 | phone、tablet；可使用本地 HarmonyOS 7 手机镜像 |
| Bundle | `com.example.uestc_charger_monitor` |

本机设备名称、SDK 安装路径和签名材料不属于仓库配置。安装 CLI 的官方命令为 `npm install -g @deveco/deveco-cli@stable`，可用 `devecocli --version` 检查；本次验证使用 `1.3.13-alpha`，它是 CLI 的预发布版本，不代表项目使用了 Beta SDK。

在工程根目录执行：

```powershell
# 在当前终端指定自己的 DevEco Studio 安装目录，不将路径保存进仓库。
$env:DEVECO_CLI_STUDIO_PATH = Read-Host 'DevEco Studio 安装目录'
$env:DEVECO_SDK_HOME = "$env:DEVECO_CLI_STUDIO_PATH\sdk"

# CLI 自动执行依赖安装、Hvigor 同步和 HAP 构建。
devecocli build

# 选择已有的 HarmonyOS 7 模拟器。
devecocli emulator list
$deviceName = Read-Host '模拟器实例名称'
devecocli emulator start $deviceName
devecocli device list
devecocli run --device $deviceName --debug-line
```

`$deviceName` 使用 `emulator list` 显示的实例名称。无窗口环境可给 `emulator start` 加 `--no-window`。

默认产物为 `entry/build/default/outputs/default/entry-default-unsigned.hap`，当前配置用于允许安装未签名调试包的本地模拟器。真机调试或发布前，使用 DevEco Studio 的 Signing Configs 或 `devecocli signature generate` 配置自己的证书、描述文件和签名；不要复用其他开发者的路径或将签名材料提交到仓库。

### 定位与调试

监控默认站点不要求位置权限。进入选站器不会主动定位。点击「查找附近 → 设备位置」时才申请位置；「校园位置」直接使用校区坐标。用户仅允许模糊定位也可继续查询。定位权限仅声明为使用期间访问。

- 系统定位开关关闭：提示打开设置；未查询时不宣称已使用默认位置。
- 用户拒绝授权、设备不支持定位或定位超时：显示回退状态，按 `ApiConfig` 中的清水河校区附近默认坐标查询。
- 缺少有效坐标的站点显示「距离未知」，不显示成 0 米；有效距离按直线距离排序。
- 模拟器没有真实 GPS；测试附近查询时可注入坐标，返回结果不能用于证明真实设备定位精度。

```powershell
devecocli emulator geolocation --target $deviceName --latitude 30.751 --longitude 103.925
devecocli ui layout --device $deviceName
devecocli ui screenshot --device $deviceName --path .deveco/screenshot.png
devecocli log --device $deviceName --bundle-name com.example.uestc_charger_monitor --tail 100
devecocli log --device $deviceName --bundle-name com.example.uestc_charger_monitor --crash --from 5m
```

若进入配置页仍显示定位未开启，需要先在模拟器系统设置中启用位置服务并授权。CLI 截图路径如已存在，请换用新文件名。

## 接口与数据边界

接口配置集中在 [ApiConfig.ets](entry/src/main/ets/pages/ApiConfig.ets)。当前向 `https://wemp.issks.com` 请求数据：

| 方法 | 路径 | 用途 |
| --- | --- | --- |
| GET | `/charge/v1/outlet/station/outlets/{stationId}` | 站点插座与状态 |
| GET | `/charge/v1/charging/outlet/{outletNo}` | 占用插座详情 |
| POST | `/device/v1/near/station` | 坐标附近的站点 |

请求的 Origin / Referer 使用 `https://api.issks.com`。附近查询单次请求最多 200 个站点；页面展示的是接口结果，不保证覆盖整个区域。状态更新频率和可用性取决于第三方服务与本地缓存。设备坐标会随附近查询发送给该服务；常用站点组合和主题偏好保存在应用沙箱中的 Preferences，当前没有云同步和备份扩展。

## HarmonyOS 7 适配

- `compileSdkVersion`、`targetSdkVersion`、`compatibleSdkVersion` 均设为 `26.0.0`，`modelVersion` 同步为 `26.0.0`。
- 使用 `@kit.NetworkKit`、`@kit.ArkData`、`@kit.ArkUI` 等 Kit 入口；偏好存储使用显式注入的 Context。
- 弹窗通过 `UIContext.getPromptAction()` 调用，地图复位动画通过 `UIContext.animateTo()` 调用。
- HDS 沉浸材质用于底部 TabBar 的有效区域；当前工作区另为 Toggle、Slider、菜单和站点信息面板接入能力检测后的原生材质，地图自定义浮层使用薄背景模糊。不支持原生材质时回退；移除了低版本底栏分支。
- 地图工具栏和保存按钮避让浮动底栏，复位操作不再被页签触摸区域遮挡。
- 搜索栏和分段控件使用 V2 `@Event` 声明对外事件，避免把普通或 `private` 字段当成受管理的事件接口。
- 清理空备份扩展、空测试模板与未引用组件，将过期架构说明和优化清单合并到本 README；`oh_modules`、构建产物、IDE 文件和本机路径不再作为源码维护。

截至 2026-11-25，官方 `26.0.0` 为 Release，`26.0.1` 为 Beta1。本项目选择正式版，不将营销系统版本 `7.0.0` 直接填入 SDK 配置。

参考：[26.0.0 Release 配套信息](https://developer.huawei.com/consumer/cn/doc/harmonyos-releases/overview-2600/)、[26.0.1 Beta1 配套信息](https://developer.huawei.com/consumer/cn/doc/harmonyos-releases/overview-2601/)、[向 API 26.0.0 升级指导](https://developer.huawei.com/consumer/cn/doc/harmonyos-releases/upgrade-adaptation/)、[API 26 行为变更](https://developer.huawei.com/consumer/cn/doc/harmonyos-releases/changelogs-overview-2600/)。

## 验证范围

逻辑回归使用 SDK 自带的 TypeScript 编译器加载当前 ArkTS 模块。`test-core` 通过内存 Preferences 验证配置增删改、默认配置迁移与恢复、并发写入、配置损坏保护、写盘失败回滚、监听回调异常、选择站点完整性和外观设置回滚。

```powershell
node scripts/test-core.cjs
node scripts/test-refresh.cjs
node scripts/test-station-picker.cjs
node scripts/test-monitor.cjs
node scripts/test-network.cjs
node scripts/test-map-location-settings.cjs
node scripts/test-map-location-controller.cjs
node scripts/test-map-location.cjs
node scripts/test-map-component.cjs
node scripts/test-map-navigation.cjs
```

刷新脚本用可控时钟、站点服务替身和模拟 HTTP 响应，覆盖冷却与慢请求互斥、全部或部分失败、并发上限、缓存清除后的旧响应、定位来源与实际获取时间，以及功率单位和缺失字段的解析。

逐按钮的源码审查、逻辑测试覆盖和模拟器验证状态记录在 [功能审查报告](docs/function-audit.md)。本轮模拟器状态应按实际执行证据回填，不沿用上一版本的通过结果。设备回归时至少核对：

1. HAP 元数据的 Release SDK 与编译 / 目标 / 最低 API；构建成功后设备上仍存在应用进程和可见页面。
2. 默认监控数据、搜索和排序、手动刷新、隐藏页面暂停自动刷新。
3. 地图缩放、拖动和复位；主题切换及重新启动后恢复。
4. 附近站点获取、权限拒绝 / 模糊授权 / 定位开关关闭的处理。
5. 配置创建、切换、编辑、默认与自定义删除、重启后不复活、删除最后配置后的空态，以及恢复默认与同名冲突；检查本次运行的崩溃记录。

本地验证日志和截图写入 `.deveco/harmony7-validation/`，该目录不提交 Git。模拟器验证不等同于真机性能测量或应用市场发布验收。

## 界面设计参考

导航使用透明背景的单色系统 Symbol，当前页签以蓝色强调。设置采用浅灰画布、圆角分组卡片与分级文字；配置详情、新增与编辑通过 Navigation / NavDestination 提供系统返回和二级页面转场，保存操作避让系统导航条。深色模式使用独立配色。

参考华为官方：[HarmonyOS Symbol](https://developer.huawei.com/consumer/cn/doc/design-guides/system-icons-0000001929854962/)、[工具栏与安全区域](https://developer.huawei.com/consumer/cn/doc/design-guides/toolbar-0000001929683232/)、[HDS 浮动页签](https://developer.huawei.com/consumer/cn/doc/HarmonyOS-Guides/ui-design-hds-tabs-bar-floating/)、[Navigation](https://developer.huawei.com/consumer/cn/doc/HarmonyOS-Guides/arkts-navigation-navigation/)。此前界面改版的模拟器截图位于 `.deveco/settings-redesign/`；本轮功能修复的验证状态以 [功能审查报告](docs/function-audit.md) 为准。

## 公开仓库与本机配置

仓库仅维护可公开的源码、资源、构建基线和文档。SDK 安装位置通过环境变量指定；设备实例、签名证书、私钥、凭据、本地日志和调试产物保存在 Git 忽略的本机文件中。请勿在构建配置或文档中写入开发者目录、私人邮箱或真实签名参数。
