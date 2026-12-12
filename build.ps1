param(
    [Parameter(Mandatory = $true)][string]$WebView2Sdk,
    [Parameter(Mandatory = $true)][string]$OutputDirectory
)

$ErrorActionPreference = 'Stop'
$sdk = (Resolve-Path -LiteralPath $WebView2Sdk).Path
$framework = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
$managed = Join-Path $sdk 'lib\net462'
$loader = Join-Path $sdk 'runtimes\win-x64\native\WebView2Loader.dll'
$core = Join-Path $managed 'Microsoft.Web.WebView2.Core.dll'
$forms = Join-Path $managed 'Microsoft.Web.WebView2.WinForms.dll'
$destination = (New-Item -ItemType Directory -Path $OutputDirectory -Force).FullName
$app = Join-Path $destination '知学堂桌面端.exe'
$references = @(
    'System.dll',
    'System.Core.dll',
    'System.Drawing.dll',
    'System.Windows.Forms.dll',
    'System.Web.Extensions.dll',
    $core,
    $forms
) | ForEach-Object { "/reference:$_" }
$options = @('/nologo', '/codepage:65001', '/target:winexe', '/platform:x64', '/optimize+',
    "/out:$app", "/win32manifest:$PSScriptRoot\app.manifest", "/win32icon:$PSScriptRoot\app.ico")

& (Join-Path $framework 'csc.exe') $options $references "$PSScriptRoot\Desktop.cs" "$PSScriptRoot\ZhihuSession.cs" "$PSScriptRoot\PlaybackSurface.cs" "$PSScriptRoot\StudyShelfPanel.cs"
if ($LASTEXITCODE -ne 0) { throw "Windows 构建失败，退出代码 $LASTEXITCODE" }

Copy-Item -LiteralPath $core, $forms, $loader -Destination $destination -Force
$thirdParty = (New-Item -ItemType Directory -Path (Join-Path $destination '第三方声明') -Force).FullName
Copy-Item -LiteralPath (Join-Path $sdk 'LICENSE.txt'), (Join-Path $sdk 'NOTICE.txt') -Destination $thirdParty -Force
$uiSource = Join-Path $PSScriptRoot 'ui'
$uiTarget = (New-Item -ItemType Directory -Path (Join-Path $destination 'ui') -Force).FullName
Get-ChildItem -LiteralPath $uiSource | Copy-Item -Destination $uiTarget -Recurse -Force
$fileVersion = (Get-Item -LiteralPath $app).VersionInfo
$version = '{0}.{1}.{2}' -f $fileVersion.FileMajorPart, $fileVersion.FileMinorPart, $fileVersion.FileBuildPart
$indexPath = Join-Path $uiTarget 'index.html'
$index = [System.IO.File]::ReadAllText($indexPath).Replace('<!--app-version-->', " v$version")
[System.IO.File]::WriteAllText($indexPath, $index, [System.Text.UTF8Encoding]::new($false))
$releaseDocs = @('使用说明.txt', 'LICENSE', 'THIRD-PARTY-NOTICES.md') | ForEach-Object { Join-Path $PSScriptRoot $_ }
Copy-Item -LiteralPath $releaseDocs -Destination $destination -Force
