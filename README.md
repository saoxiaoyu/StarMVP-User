# StarMVP User · 职涯星管家

<p align="center">
  <a href="docs/images/miniprogram-code.jpg"><img src="docs/images/miniprogram-code.jpg" alt="职涯星管家小程序码" width="240"></a>
  <br>
  微信扫一扫，打开小程序
</p>

<p align="center">
  <strong>配套管理端 · <a href="https://github.com/saoxiaoyu/StarMVP-Admin">StarMVP-Admin</a></strong>
</p>

面向校园社团成员的原生微信小程序。用户可以浏览活动、查看星辰积分榜、每日拾星签到，以及在个人中心查看积分记录和徽章。

## 运行截图

截图来自微信开发者工具的 iPhone 12/13 系列模拟器，运行于 Skyline 和基础库 `3.17.3`。活动、邮箱、昵称和积分使用隔离预览中的虚构数据。

| 近期活动 | 星际天梯 | 个人中心 |
| :---: | :---: | :---: |
| <img alt="近期活动列表" src="docs/images/activity.png" width="250"> | <img alt="星际天梯总榜" src="docs/images/ladder.png" width="250"> | <img alt="个人中心与每日拾星" src="docs/images/profile.png" width="250"> |

<details>
<summary>查看活动详情截图</summary>

<img alt="活动详情，显示时间、地点和星辰奖励" src="docs/images/activity-detail.png" width="250">

</details>

## 1. 在微信开发者工具里打开

准备微信开发者工具和 Node.js/npm。项目使用原生 JavaScript、WXML、WXSS、Skyline 和 Glass Easel。`project.config.json` 默认指定基础库 `3.17.3`。

可使用 Git 克隆，也可以在 GitHub 选择「Code → Download ZIP」并解压。以下命令均从含 `project.config.json` 的仓库根目录执行。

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
3. 选择「工具 → 构建 npm」。看到成功提示后，确认 `miniprogram/miniprogram_npm/weapp-qrcode-canvas-2d/` 已生成。
4. 在「详情 → 本地设置」查看调试基础库与 Skyline 渲染设置。点击右上角的「编译」。
5. 在模拟器底部依次切换活动、天梯和个人中心，检查导航和页面布局。

留空 `cloud.envId` 可以检查导航和页面布局。活动与榜单会呈现空态或加载失败提示，个人中心显示游客入口。活动数据、登录、签到和积分需要下一节的云端配置。

## 2. 接入自己的微信云开发环境

本仓库提供用户端前端。云函数、数据库、云存储素材和管理端由部署者准备。先用你的小程序 AppID 在微信开发者工具导入项目，再按下表填写 `miniprogram/config.local.js`。

1. 在微信开发者工具点「云开发」，创建或选择自己的测试环境。使用共享环境时，先在资源方完成 AppID 授权。
2. 把环境 ID 写入下表对应字段并重新编译。若调试器仍报告 `Cloud not initialized yet`，检查 AppID、环境归属和授权。
3. 部署[云端接口清单](docs/cloud-api.md)里的函数，准备活动集合和可读的测试封面，再添加测试用户。
4. 联调时从游客活动列表和匿名榜单开始。先确认读操作，再用测试账号验证注册、拾星和审批提交。

| 配置项 | 填写方式 |
| --- | --- |
| `cloud.envId` | 自己创建或获授权的云开发环境 ID。 |
| `cloud.resourceAppId` | 使用当前小程序自己的云环境时留空。使用共享环境时填资源方小程序 AppID，并先让资源方在云开发控制台授权当前小程序。 |
| `campusEmailDomain` | 允许注册的校园邮箱域名，例如 `school.example`，无需加 `@`。后端也要校验同一域名。留空时注册表单不会请求发送验证码。 |
| `emailTutorialFileId` | 可选。上传自己的邮箱教程图后填写云存储文件 ID。留空时隐藏教程入口。 |
| `badgeImages` | 可选。以徽章 ID 为键配置静态图片路径或云存储文件 ID，例如 `badge_first_activity`。留空时使用默认占位图。 |
| `ads.startupAdUnitId`、`ads.endedActivityAdUnitId` | 可选。填写当前 AppID 对应的广告位 ID。留空时关闭对应广告。 |

本地配置示例中的环境 ID 和域名需要按实际部署填写。

```js
module.exports = {
    cloud: { envId: 'your-env-id', resourceAppId: '' },
    campusEmailDomain: 'school.example',
    emailTutorialFileId: '',
    badgeImages: { badge_first_activity: '/images/zhanwei.png' },
    ads: { startupAdUnitId: '', endedActivityAdUnitId: '' }
};
```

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

活动详情直接按活动 ID 读取 `activities` 集合。接口字段、开发顺序、存储和权限边界见[云端接口与数据说明](docs/cloud-api.md)。

微信正式发布前，请将 `miniprogram/subpkg/agreement/` 与 `miniprogram/subpkg/privacy/` 中的示例文案换成项目实际使用的服务协议及隐私保护指引，并在微信公众平台同步更新隐私配置。

## 3. 测试环境验收

| 操作 | 应看到的结果 |
| --- | --- |
| 游客打开活动页并点击一张卡片 | 列表能滚动，详情的活动 ID、标题、日期和封面与列表一致。 |
| 游客打开天梯 | 总榜最多 20 条匿名积分，年级榜提示登录。 |
| 使用测试邮箱登录 | 验证码可发送和验证，头像可以上传，个人中心切换为会员态。 |
| 登录后打开总榜与年级榜 | 总榜和年级榜均能读取与分页，年级与部署规则一致。 |
| 在个人中心执行每日拾星 | 积分、积分流水和签到日历一致。同一个账号同一个北京时间自然日只成功一次。 |
| 使用有权限的测试账号检查活动签到 | 星码可生成和读取，签到名单提交后进入审批，重复提交有明确提示。 |
| 退出并回到天梯和个人中心 | 个人中心回到游客态，天梯切回匿名预览。 |

## 4. 目录和排错

```text
StarMVP-User/
├── project.config.json
├── code_obfuscation_config.json
├── uploadCloudFunction.sh
├── miniprogram/
│   ├── config.example.js
│   ├── pages/
│   ├── subpkg/
│   ├── components/
│   ├── images/
│   └── utils/
└── docs/
    ├── cloud-api.md
    └── images/
```

`code_obfuscation_config.json` 是可选的微信代码加固配置。`uploadCloudFunction.sh` 是给已具备自有云函数源码的部署者使用的 CLI 封装，参数和示例见[云端接口与数据说明](docs/cloud-api.md)。

| 遇到的问题 | 检查位置 |
| --- | --- |
| 找不到 `config.local.js` | 把模板复制到 `miniprogram/`，文件名用 `config.local.js`。 |
| 找不到 `weapp-qrcode-canvas-2d` | 在仓库根目录执行 `npm ci --prefix miniprogram`，在开发者工具重新「构建 npm」。 |
| 云调用或图片下载失败 | 检查 AppID、环境 ID、共享授权、函数名称和云存储权限。 |
| 有活动列表，详情打不开 | 检查列表的 `_id` 是否是 `activities` 集合中实际存在且当前用户可读的文档 ID。 |
| 排行榜一直加载或第三页无数据 | 检查 `type`、`offset`、`limit` 和返回条数。游客 `preview` 只返回匿名积分。 |
| 验证码未发送或注册失败 | 检查前后端邮箱域名、邮件配置和该部署的学号与年级规则。 |

相关资料见[微信开发者工具](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html)、[微信小程序 npm 构建](https://github.com/wechat-miniprogram/miniprogram-ci-dist#readme)和[腾讯云开发文档](https://docs.cloudbase.net/)。

## 许可证

仓库采用 [MIT License](LICENSE)。二维码依赖通过 npm 单独安装，沿用其各自的许可证。
