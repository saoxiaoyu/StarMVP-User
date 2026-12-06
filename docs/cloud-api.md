# 云端接口与数据说明

这个仓库包含用户端小程序。已有管理端及云端项目可以按本文对接。如果要从头搭建后端，请使用自己的云环境、数据库、邮件服务和云存储。

## 初始化和部署顺序

1. 在测试环境准备活动数据，部署 `getLaunchData`、`getActivities`、`getLadder`。先检查三个游客页面能进入，随后检查活动详情和匿名榜单。
2. 部署 `sendVerifyEmail`、`confirmVerify`，配置服务端校园邮箱域名和邮件凭据，允许经过验证的登录流程上传头像。完成首登、退出和再次登录。
3. 部署个人中心、星码和活动签到函数。用专门的测试账号和活动验证积分写入、查重和审批。

用户端通过 `wx.cloud.callFunction` 调用云函数，调用包装位于 [utils/cloud.js](../miniprogram/utils/cloud.js)。下表的「返回」指 `response.result` 的内容，多数接口使用 `{ code: 0, data: ... }`。错误响应通常带 `msg`。几个接口还读取顶层字段，不能把这些字段一起塞进 `data`。

## 活动与天梯

| 函数 | 请求 | 成功返回 |
| --- | --- | --- |
| `getLaunchData` | 无 | `data: { userInfo, activities, settings }`。游客的 `userInfo` 为 `null`。 |
| `getActivities` | `{ offset, limit, sortBy }`，或活动签到场景的 `{ offset, limit, activeOnly: true }` | `data: Activity[]`。可在顶层返回布尔型 `hasMore`。 |
| `getLadder` | 游客 `{ type: 'preview' }`。会员 `{ type: 'global' 或 'grade', offset, limit }` | `data: RankEntry[]`。年级榜可加顶层 `myGrade`。游客项仅需 `stars`，最多 20 条。 |

活动卡片依赖 `_id`、`title`、`startDate`、`endDate`、`location`、`activityType`、`activityTypeColor`、`imgUrl`。日期使用 `YYYY-MM-DD`，列表分页时传 `sortBy: 'activityTime'`。活动详情还读取 `description`、`stars` 和 `isDeleted`。列表的 `_id` 必须对应 `activities` 集合里的真实文档 ID，详情页直接调用云数据库读取该文档。后端应限制客户端只读取可公开的活动记录，确认软删除或未发布的记录不会泄漏。

会员榜单项使用 `_id`、`_openid`、`nickname`、`avatarUrl` 和 `stars`。年级筛选依据已认证用户的账号信息。游客接口只返回积分值，会员身份和排行权限由服务端判定。

## 校园邮箱和个人中心

| 函数 | 请求 | 成功返回 |
| --- | --- | --- |
| `sendVerifyEmail` | `{ email }` | `code: 0`。 |
| `confirmVerify` | `{ email, code, nickname, avatarUrl, studentId, grade }` | `data: { userInfo }`，资料必须有 `_id`。 |
| `getPointsHistory` | 无 | `data` 为流水数组，记录包括 `_id`、`createdAt`、`reason` 和积分增减值 `amount`。 |
| `getBadgesByIds` | `{ badgeIds }` | `data` 为徽章资料数组，按 `badgeId` 匹配。系统徽章基础资料也可从用户端注册表读取。 |
| `getCheckinCalendar` | `{ year, month }`，月份为 1–12 | `data: { year, month, checkinDays, streak }`，`checkinDays` 为当月签到日期的数字数组。 |
| `checkin` | 无 | 顶层 `newStars` 为此次成功获得的积分。 |

邮箱规则从 `campusEmailDomain` 读取。默认实现使用纯数字邮箱前缀作为学号，非数字前缀时要求填写学号，当前年级取学号第 3、4 位并加 `20`。学校规则不同的话，请同步修改 [email.js](../miniprogram/subpkg/login/email.js)、[login.js](../miniprogram/subpkg/login/login.js) 和后端校验。

前端在确认注册前将本地头像上传到 `avatars/`，随后将上传返回的 File ID 传给 `confirmVerify`。需要为该流程配置云存储权限，并根据产品实际使用情况告知用户头像、昵称和邮箱的使用范围。建议用服务端认证身份归属资料。验证码应有有效期、频率限制和单次使用规则。每日拾星的重复校验和积分写入由服务端按北京时间处理。

## 星码与活动签到

| 函数 | 请求 | 成功返回 |
| --- | --- | --- |
| `cryptoStarCode` | `{ action: 'encrypt' 或 'decrypt', payload }` | 加密返回 `data` 字符串供二维码绘制。解密返回 `data` 对象，包含 `studentId`、`timestamp` 等字段。 |
| `checkUserSubmissionExists` | `{ activityId }` | 顶层 `exists`，已提交时使用顶层 `submittedAt`。 |
| `submitCheckinFromUser` | `{ activityId, list }` | `code: 0` 表示已提交。代码 `-409` 用于表示重复提交。 |

成员在个人中心生成自己的星码。有活动签到权限的测试角色可以选择活动、扫码、核对名单并提交审批。云端需要重新确认操作者身份、活动资格、星码有效期和同活动重复提交规则。服务端签名密钥放在云环境中。

## 可选用 CLI 部署自有云函数

优先在自己的后端项目中，用微信开发者工具为每个云函数选择「上传并部署」。也可以打开支持 Bash 的终端，从本仓库根目录执行下面命令。第一个参数是已安装的微信开发者工具 CLI 路径，从第四个参数开始是你自己的云函数目录。

```bash
bash uploadCloudFunction.sh '/path/to/cli' 'your-env-id' '/path/to/backend' '/path/to/backend/cloudfunctions/getLaunchData' '/path/to/backend/cloudfunctions/getActivities'
```

脚本使用开发者工具的 `cloud functions deploy --paths` 和云端 npm 安装选项。执行前检查云环境和项目归属，确认每个云函数目录含自己的入口与依赖声明。
