# 知学堂桌面端

面向 Windows x64 的非官方知乎知学堂学习工具。可同步账号有权访问的课程、查看直播日历、播放录播与回放，以及保存观看进度和课节笔记。

## 下载与安装

前往 [GitHub Releases](https://github.com/pxyxp/zhixuetang-desktop/releases) 选择版本，或直接打开[最新版下载页](https://github.com/pxyxp/zhixuetang-desktop/releases/latest)。

- **安装版 EXE** 会为当前 Windows 用户安装应用，并创建开始菜单入口。可以在 Windows 设置中卸载。卸载会保留本机学习记录和 WebView2 配置，便于重装或继续使用便携版。
- **便携版 ZIP** 解压整个压缩包后，运行 `知学堂桌面端.exe`。请保留同目录下的 `ui` 和 DLL 文件。

运行需要 .NET Framework 4.7.2 或更新版本，以及 [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。此版本的程序和安装包未做 Authenticode 签名，Windows 可能显示 SmartScreen 提示。可用发布页附带的 `SHA256SUMS.txt` 核对下载。

## 界面预览

以下截图取自 Windows 客户端，使用演示课程和账号数据。

### 学习首页

点「继续观看」回到上次进度。课程日历支持按日期查看直播安排，「我的课程」按类型展示已同步课程。

![学习首页展示续播入口、课程日历和我的课程](docs/images/learning-home.png)

### 直播课表

正在直播、即将开播和已结束的课节分组显示。可在右上角开启开播提醒。

![直播课表展示开播提醒、直播时间与回放入口](docs/images/live-schedule.png)

### 课节播放器

在右侧搜索课节，双击课节标题切换播放。下方控制条可拖动进度、调节音量和倍速。

![课节播放器展示播放画面、控制条和可搜索的课程目录](docs/images/course-player.png)

## 项目与数据说明

本项目独立开发，与知乎及知乎知学堂没有隶属、合作或授权关系。知乎及知乎知学堂的名称、标识和相关课程内容归各权利人所有。项目的 MIT 许可适用于仓库内本项目有权授权的代码及文档。平台课程、讲义、商标和第三方依赖按各自权利和条款使用。

登录由知乎的网页处理。登录会话由本机 WebView2 配置管理。应用将课程缓存、本地笔记和观看进度保存于当前 Windows 用户的数据目录 `%LOCALAPPDATA%\ZhikeDesktop`。发布包中的示例为演示素材。使用实际课程时，请遵守[知乎知学堂用户协议](https://www.zhihu.com/education/terms/user-agreement)及课程授权范围。课程可用性取决于账号权限和知乎网页的支持情况。

提交问题时，请先移除截图或日志中的账号信息、登录数据和付费课程内容。

## 从源码构建

解压 [Microsoft.Web.WebView2 1.0.3537.50 NuGet 包](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.3537.50)，然后在 Windows PowerShell 中运行。

```powershell
.\build.ps1 -WebView2Sdk "<WebView2 SDK 解压目录>" -OutputDirectory dist
```

安装包由 NSIS 3.13 编译。先构建 `dist`，再在仓库根目录运行。

```powershell
makensis /INPUTCHARSET UTF8 "/DPAYLOAD=$PWD\dist" .\installer.nsi
```

项目许可证见 [LICENSE](LICENSE)，依赖与素材声明见 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)。
