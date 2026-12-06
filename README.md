# StarMVP User · 职涯星管家

面向校园社团成员的原生微信小程序。用户可以浏览活动、查看星辰积分榜、每日拾星签到，以及在个人中心查看积分记录和徽章。

![近期活动、星际天梯和个人中心的界面示意，均为虚构数据](docs/images/pages.png)

*界面示意，使用虚构数据。*

## 1. 在微信开发者工具里打开

准备微信开发者工具和 Node.js/npm。项目使用 Skyline 和 Glass Easel，`project.config.json` 默认指定基础库 `3.17.3`。

```bash
git clone https://github.com/saoxiaoyu/StarMVP-User.git
cd StarMVP-User
npm ci --prefix miniprogram
```

复制配置模板。用文件管理器复制后重命名也可以。

**Windows PowerShell**

```powershell
Copy-Item miniprogram/config.example.js miniprogram/config.local.js
```

**macOS / Linux**

```bash
cp miniprogram/config.example.js miniprogram/config.local.js
```

1. 在微信开发者工具选择「导入项目」。目录选含有 `project.config.json` 的 `StarMVP-User` 仓库根目录。
2. 仅查看前端时，可在导入界面申请并选择小程序测试号，或填写自己可用的小程序 AppID。联调云端时使用已开通云开发、或已获共享授权的小程序 AppID。
3. 选择「工具 → 构建 npm」，生成 `miniprogram/miniprogram_npm/`，再点击「编译」。

留空 `cloud.envId` 可以检查导航和页面布局。活动与榜单会呈现空态或加载失败提示，个人中心显示游客入口。活动数据、登录、签到和积分需要下一节的云端配置。

![从复制配置、导入项目、构建 npm 到编译预览和连接云端的流程示意](docs/images/setup.png)

## 2. 接入自己的微信云开发环境

本仓库提供用户端前端。云函数、数据库、云存储素材和管理端由部署者准备。先用你的小程序 AppID 在微信开发者工具导入项目，再按下表填写 `miniprogram/config.local.js`。

| 配置项 | 填写方式 |
| --- | --- |
| `cloud.envId` | 自己创建或获授权的云开发环境 ID。 |
| `cloud.resourceAppId` | 使用当前小程序自己的云环境时留空。使用共享环境时填资源方小程序 AppID，并先让资源方在云开发控制台授权当前小程序。 |
| `campusEmailDomain` | 允许注册的校园邮箱域名，例如 `school.example`，无需加 `@`。后端也要校验同一域名。留空时注册表单不会请求发送验证码。 |
| `emailTutorialFileId` | 可选。上传自己的邮箱教程图后填写云存储文件 ID。留空时隐藏教程入口。 |
| `badgeImages` | 可选。以徽章 ID 为键配置静态图片路径或云存储文件 ID，例如 `badge_first_activity`。留空时使用默认占位图。 |
| `ads.startupAdUnitId`、`ads.endedActivityAdUnitId` | 可选。填写当前 AppID 对应的广告位 ID。留空时关闭对应广告。 |

`config.local.js`、开发者工具的私有配置和 npm 构建产物已加入 `.gitignore`。开发者工具可能把你选择的 AppID 写进 `project.config.json`。提交到公共仓库前，清空其中的 `appid`。邮件凭据、签名密钥和小程序 AppSecret 应保存在服务端。

### 前端调用的云函数

部署同名云函数或调整前端调用。微信云开发把函数结果放在 `response.result` 中。应用把 `result.code === 0` 视为成功，通常从 `result.data` 取业务数据，失败提示可读 `result.msg`。

| 功能 | 云函数 | 接口要点 |
| --- | --- | --- |
| 启动和活动 | `getLaunchData`、`getActivities` | 启动返回 `{ userInfo, activities, settings }`，游客的 `userInfo` 为 `null`。活动列表支持 `offset`、`limit`，签到选活动时传 `activeOnly`。 |
| 天梯 | `getLadder` | `type` 支持 `preview`、`global` 和 `grade`。游客预览最多 20 项，只需要 `stars`。会员榜分页，年级榜可返回顶层 `myGrade`。 |
| 校园邮箱登录 | `sendVerifyEmail`、`confirmVerify` | 发送及校验验证码，处理学号、年级、头像和昵称绑定。确认接口详见 `miniprogram/subpkg/login/login.js` 的 `executeRegistration`。 |
| 个人中心 | `getPointsHistory`、`getBadgesByIds`、`getCheckinCalendar`、`checkin` | 分别提供积分流水、按 `badgeIds` 读取徽章、按 `year` 和 `month` 查询签到，以及每日拾星。 |
| 星码与活动签到 | `cryptoStarCode`、`checkUserSubmissionExists`、`submitCheckinFromUser` | 处理星码生成和验证、重复提交查询、活动签到提交。签名密钥及签到资格、有效期和重复提交校验由服务端管理。 |

完整的请求参数和响应字段可以从 `miniprogram/utils/cloud.js` 的 `callFn` 调用点向上查看。建议先验证游客活动列表和匿名榜单，再用测试账号联调登录、积分、徽章与签到。

微信正式发布前，请将 `miniprogram/subpkg/agreement/` 与 `miniprogram/subpkg/privacy/` 中的示例文案换成项目实际使用的服务协议及隐私保护指引，并在微信公众平台同步更新隐私配置。

## 3. 目录和排错

```text
StarMVP-User/
├── project.config.json
├── miniprogram/
│   ├── config.example.js
│   ├── pages/
│   ├── subpkg/
│   ├── components/
│   ├── images/
│   └── utils/
└── docs/images/
```

| 遇到的问题 | 检查位置 |
| --- | --- |
| 找不到 `config.local.js` | 把模板复制到 `miniprogram/`，文件名用 `config.local.js`。 |
| 找不到 `weapp-qrcode-canvas-2d` | 在仓库根目录执行 `npm ci --prefix miniprogram`，在开发者工具重新「构建 npm」。 |
| 云调用或图片下载失败 | 检查 AppID、环境 ID、共享授权、函数名称和云存储权限。 |
| 验证码未发送或注册失败 | 检查前后端邮箱域名、邮件配置和该部署的学号与年级规则。 |

相关资料见[微信开发者工具](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html)、[微信小程序 npm 构建](https://github.com/wechat-miniprogram/miniprogram-ci-dist#readme)和[腾讯云开发文档](https://docs.cloudbase.net/)。

## 许可证

仓库采用 [MIT License](LICENSE)。二维码依赖通过 npm 单独安装，沿用其各自的许可证。
