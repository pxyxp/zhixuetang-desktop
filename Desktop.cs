using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle(Zhike.Desktop.AppName)]
[assembly: AssemblyProduct(Zhike.Desktop.AppName)]
[assembly: AssemblyFileVersion("0.6.34.0")]

namespace Zhike
{
    internal static class Desktop
    {
        internal const string AppName = "知学堂桌面端";
        internal const string LocalOrigin = "https://zhike.example";
        internal const string LegacyOrigin = "https://zhike.local";
        internal static readonly JavaScriptSerializer Json = new JavaScriptSerializer();

        [STAThread]
        private static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            string dataRoot = Environment.GetEnvironmentVariable("ZHIKE_PROFILE_ROOT");
            if (string.IsNullOrWhiteSpace(dataRoot))
            {
                dataRoot = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "ZhikeDesktop");
            }
            Application.Run(new LibraryWindow(dataRoot));
        }

        internal static bool IsOfficial(string input, out Uri uri)
        {
            return Uri.TryCreate(input, UriKind.Absolute, out uri)
                && uri.Scheme == Uri.UriSchemeHttps && uri.IsDefaultPort && string.IsNullOrEmpty(uri.UserInfo)
                && (uri.IdnHost.Equals("zhihu.com", StringComparison.OrdinalIgnoreCase)
                    || uri.IdnHost.EndsWith(".zhihu.com", StringComparison.OrdinalIgnoreCase));
        }

        internal static bool IsLocal(string input)
        {
            Uri uri;
            return Uri.TryCreate(input, UriKind.Absolute, out uri) && uri.IsDefaultPort
                && uri.Scheme == Uri.UriSchemeHttps && string.IsNullOrEmpty(uri.UserInfo) &&
                (uri.Host == "zhike.example" || uri.Host == "zhike.local");
        }

        internal static string Field(Dictionary<string, object> values, string key)
        {
            object value;
            return values.TryGetValue(key, out value) ? value as string : null;
        }

        internal static bool ReadNumber(Dictionary<string, object> values, string key, out double number)
        {
            object value;
            number = 0;
            return values.TryGetValue(key, out value) && value != null
                && double.TryParse(Convert.ToString(value, CultureInfo.InvariantCulture),
                    NumberStyles.Float, CultureInfo.InvariantCulture, out number)
                && !double.IsInfinity(number) && !double.IsNaN(number);
        }

        internal static void RestrictSettings(CoreWebView2 web, bool allowMessages)
        {
            web.Settings.IsWebMessageEnabled = allowMessages;
            web.Settings.AreHostObjectsAllowed = false;
            web.Settings.AreDefaultScriptDialogsEnabled = true;
            web.Settings.AreDevToolsEnabled = false;
            web.Settings.IsStatusBarEnabled = false;
        }

        internal static void OpenBrowser(Uri uri)
        {
            try { Process.Start(new ProcessStartInfo(uri.AbsoluteUri) { UseShellExecute = true }); }
            catch (Exception)
            {
                MessageBox.Show("无法打开系统浏览器。请复制链接后手动打开。", AppName,
                    MessageBoxButtons.OK, MessageBoxIcon.Information);
            }
        }
    }

    internal class DesktopWindow : Form
    {
        private const int DwmTransitionsForcedDisabled = 3;
        private const int DwmExtendedFrameBounds = 9;
        private const int DwmUseImmersiveDarkModeLegacy = 19;
        private const int DwmUseImmersiveDarkMode = 20;
        private const int DwmBorderColor = 34;
        private const int DwmCaptionColor = 35;
        private const int DwmTextColor = 36;
        private const int NonClientLeftButtonDown = 0x00A1;
        private const int Moving = 0x0216;
        private const int EnterSizeMove = 0x0231;
        private const int ExitSizeMove = 0x0232;
        private const int DpiChangedMessage = 0x02E0;
        private const int HitCaption = 2;
        private const int EdgeSnapDistance = 14;

        [StructLayout(LayoutKind.Sequential)]
        private struct WindowRect
        {
            public int Left, Top, Right, Bottom;
        }

        [DllImport("dwmapi.dll")]
        private static extern int DwmSetWindowAttribute(IntPtr window, int attribute, ref int value, int size);

        [DllImport("dwmapi.dll")]
        private static extern int DwmGetWindowAttribute(IntPtr window, int attribute, out WindowRect value, int size);

        [DllImport("user32.dll")]
        private static extern bool GetWindowRect(IntPtr window, out WindowRect bounds);

        [DllImport("user32.dll")]
        private static extern bool ReleaseCapture();

        [DllImport("user32.dll")]
        private static extern IntPtr SendMessage(IntPtr window, int message, IntPtr wParam, IntPtr lParam);

        private Rectangle normalBounds;
        private FormWindowState normalState;
        private bool fullScreen;
        private Padding? movingFrameInsets;
        protected bool IsFullScreen { get { return fullScreen; } }

        protected DesktopWindow()
        {
            Font = new Font("Microsoft YaHei UI", 9F);
            AutoScaleMode = AutoScaleMode.Dpi;
            StartPosition = FormStartPosition.CenterScreen;
        }

        protected override void WndProc(ref Message message)
        {
            if (message.Msg == EnterSizeMove || message.Msg == ExitSizeMove || message.Msg == DpiChangedMessage)
                movingFrameInsets = null;

            if (message.Msg == Moving && message.LParam != IntPtr.Zero && !fullScreen && WindowState == FormWindowState.Normal)
            {
                SnapMovingWindow(message.LParam);
                message.Result = new IntPtr(1);
                return;
            }

            base.WndProc(ref message);
        }

        private void SnapMovingWindow(IntPtr rectangle)
        {
            if (!movingFrameInsets.HasValue) movingFrameInsets = ReadFrameInsets();
            Padding frame = movingFrameInsets.Value;
            var bounds = (WindowRect)Marshal.PtrToStructure(rectangle, typeof(WindowRect));
            Rectangle workArea = Screen.FromPoint(Cursor.Position).WorkingArea;
            int distance = (int)Math.Round(EdgeSnapDistance * DeviceDpi / 96.0);
            int x = SnapOffset(workArea.Left - (bounds.Left + frame.Left),
                workArea.Right - (bounds.Right - frame.Right), distance);
            int y = SnapOffset(workArea.Top - (bounds.Top + frame.Top),
                workArea.Bottom - (bounds.Bottom - frame.Bottom), distance);
            if (x == 0 && y == 0) return;
            bounds.Left += x;
            bounds.Right += x;
            bounds.Top += y;
            bounds.Bottom += y;
            Marshal.StructureToPtr(bounds, rectangle, false);
        }

        private Padding ReadFrameInsets()
        {
            WindowRect window, visible;
            if (!GetWindowRect(Handle, out window) ||
                DwmGetWindowAttribute(Handle, DwmExtendedFrameBounds, out visible, Marshal.SizeOf(typeof(WindowRect))) != 0)
                return Padding.Empty;
            return new Padding(visible.Left - window.Left, visible.Top - window.Top,
                window.Right - visible.Right, window.Bottom - visible.Bottom);
        }

        private static int SnapOffset(int start, int end, int distance)
        {
            int closest = Math.Abs(start) <= Math.Abs(end) ? start : end;
            return Math.Abs(closest) <= distance ? closest : 0;
        }

        protected void ChangeFullScreen(bool enabled)
        {
            if (enabled == fullScreen) return;
            fullScreen = enabled;
            int disableTransitions = 1;
            DwmSetWindowAttribute(Handle, DwmTransitionsForcedDisabled, ref disableTransitions, sizeof(int));
            SuspendLayout();
            try
            {
                if (enabled)
                {
                    normalState = WindowState;
                    normalBounds = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
                    Rectangle screen = Screen.FromControl(this).Bounds;
                    WindowState = FormWindowState.Normal;
                    FormBorderStyle = FormBorderStyle.None;
                    Bounds = screen;
                }
                else
                {
                    FormBorderStyle = FormBorderStyle.Sizable;
                    Bounds = normalBounds;
                    WindowState = normalState;
                }
            }
            finally
            {
                ResumeLayout();
                disableTransitions = 0;
                DwmSetWindowAttribute(Handle, DwmTransitionsForcedDisabled, ref disableTransitions, sizeof(int));
            }
        }

        protected void DragWindowFromPointer()
        {
            if (fullScreen || Control.MouseButtons != MouseButtons.Left) return;
            Point pointer = Cursor.Position;
            int point = (pointer.X & 0xffff) | ((pointer.Y & 0xffff) << 16);
            ReleaseCapture();
            SendMessage(Handle, NonClientLeftButtonDown, new IntPtr(HitCaption), new IntPtr(point));
        }

        protected void SetFrameColor(Color background, bool darkCaption)
        {
            int dark = darkCaption ? 1 : 0;
            int color = ColorTranslator.ToWin32(background);
            int border = darkCaption ? color : -1;
            int text = darkCaption ? -1 : ColorTranslator.ToWin32(Color.Black);
            if (DwmSetWindowAttribute(Handle, DwmUseImmersiveDarkMode, ref dark, sizeof(int)) < 0)
                DwmSetWindowAttribute(Handle, DwmUseImmersiveDarkModeLegacy, ref dark, sizeof(int));
            DwmSetWindowAttribute(Handle, DwmBorderColor, ref border, sizeof(int));
            DwmSetWindowAttribute(Handle, DwmCaptionColor, ref color, sizeof(int));
            DwmSetWindowAttribute(Handle, DwmTextColor, ref text, sizeof(int));
        }
    }

    internal sealed class LibraryWindow : DesktopWindow
    {
        private const int WindowCaptionStyle = 0x00c00000;
        private static readonly Color LibraryBackground = Color.White;
        private static readonly Color PlaybackBackground = Color.FromArgb(30, 30, 30);
        private const string LibraryTitle = Desktop.AppName;
        private readonly string profileRoot;
        private readonly string originMarker;
        private readonly bool migrateLibrary;
        private bool markNewOrigin;
        private string migrationScript;
        private readonly WebView2 library = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = LibraryBackground };
        private readonly ZhihuSession session;
        private TableLayoutPanel startup;
        private bool accountRequested;
        private bool changingAccount;
        private bool playbackWindow;
        private bool directoryHidden;
        private int directoryWidth;
        private int directoryClosedWidth;
        private Size libraryMinimumSize;
        private FormWindowState lastWindowState;
        private CoursePanel viewer;
        private PlaybackSurface surface;
        private NotifyIcon liveNotification;
        private Timer liveNotificationTimer;
        private readonly Dictionary<string, StudyShelfPanel> studyShelves = new Dictionary<string, StudyShelfPanel>();

        internal LibraryWindow(string dataRoot)
        {
            profileRoot = dataRoot;
            originMarker = Path.Combine(profileRoot, "library-origin-v2");
            markNewOrigin = !File.Exists(originMarker);
            migrateLibrary = markNewOrigin && Directory.Exists(Path.Combine(profileRoot, "library"));
            session = new ZhihuSession(this);
            Text = LibraryTitle;
            MinimumSize = new Size(730, 558);
            ClientSize = new Size(1220, 774);
            BackColor = LibraryBackground;
            try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); }
            catch (Exception) { }
            Controls.Add(library);
            startup = new TableLayoutPanel
            {
                Dock = DockStyle.Fill, BackColor = Color.FromArgb(243, 244, 246),
                ColumnCount = 1, RowCount = 4, TabStop = false
            };
            startup.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
            startup.RowStyles.Add(new RowStyle(SizeType.Percent, 50));
            startup.RowStyles.Add(new RowStyle(SizeType.AutoSize));
            startup.RowStyles.Add(new RowStyle(SizeType.AutoSize));
            startup.RowStyles.Add(new RowStyle(SizeType.Percent, 50));
            var headingFont = new Font(Font.FontFamily, 16F, FontStyle.Bold);
            var title = new Label
            {
                Text = Desktop.AppName, AutoSize = true, Anchor = AnchorStyles.None,
                ForeColor = Color.FromArgb(23, 29, 38), Font = headingFont
            };
            title.Disposed += delegate { headingFont.Dispose(); };
            startup.Controls.Add(title, 0, 1);
            startup.Controls.Add(new Label
            {
                Text = "正在加载学习首页…", AutoSize = true, Anchor = AnchorStyles.None,
                ForeColor = Color.FromArgb(98, 107, 122), Margin = new Padding(0, 6, 0, 0)
            }, 0, 2);
            Controls.Add(startup);
            startup.BringToFront();
        }

        internal void BeginPlaybackDrag()
        {
            if (!playbackWindow || IsDisposed || IsFullScreen) return;
            BeginInvoke(new Action(delegate
            {
                if (!IsDisposed && playbackWindow) DragWindowFromPointer();
            }));
        }

        internal void RestoreMaximizedWindow()
        {
            if (!IsDisposed && !IsFullScreen && WindowState == FormWindowState.Maximized)
                WindowState = FormWindowState.Normal;
        }

        internal void RestoreWindowOnEscape(object sender, KeyEventArgs e)
        {
            if (e.KeyData == Keys.Escape && !IsDisposed) BeginInvoke(new Action(RestoreMaximizedWindow));
        }

        protected override CreateParams CreateParams
        {
            get
            {
                var parameters = base.CreateParams;
                // The player renders its caption in the client area. Keep the native resize frame.
                if (playbackWindow) parameters.Style &= ~WindowCaptionStyle;
                return parameters;
            }
        }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            SetFrameColor(playbackWindow ? PlaybackBackground : Color.White, playbackWindow);
        }

        protected override void OnResize(EventArgs e)
        {
            base.OnResize(e);
            if (studyShelves != null) foreach (var shelf in studyShelves.Values) shelf.Place();
            if (lastWindowState == WindowState) return;
            lastWindowState = WindowState;
            if (playbackWindow && WindowState != FormWindowState.Minimized) SendDirectoryLayout();
        }

        private void SetPlaybackWindow(string title)
        {
            bool enabled = !string.IsNullOrWhiteSpace(title);
            if (enabled && !playbackWindow) libraryMinimumSize = MinimumSize;
            if (!enabled && playbackWindow)
            {
                SetDirectoryHidden(false, directoryWidth);
                MinimumSize = libraryMinimumSize;
            }
            if (enabled != playbackWindow)
            {
                playbackWindow = enabled;
                SetFrameColor(enabled ? PlaybackBackground : Color.White, enabled);
                UpdateStyles();
                BackColor = enabled ? PlaybackBackground : LibraryBackground;
                library.DefaultBackgroundColor = BackColor;
            }
            Text = enabled ? title.Substring(0, Math.Min(title.Length, 240)) + " · " + Desktop.AppName : LibraryTitle;
            if (enabled) SendDirectoryLayout();
        }

        private void SetDirectoryHidden(bool hidden, int panelWidth)
        {
            if (panelWidth > 0) directoryWidth = panelWidth;
            if (directoryHidden == hidden) return;
            directoryHidden = hidden;
            if (hidden) MinimumSize = new Size(Math.Max(360, libraryMinimumSize.Width - directoryWidth), libraryMinimumSize.Height);
            if (WindowState == FormWindowState.Normal && !IsFullScreen)
            {
                if (hidden)
                {
                    int before = Width;
                    Width = Math.Max(MinimumSize.Width, Width - directoryWidth);
                    directoryClosedWidth = before - Width;
                }
                else
                {
                    int available = Math.Max(0, Screen.FromControl(this).WorkingArea.Right - Right);
                    Width += Math.Min(available, directoryClosedWidth);
                }
            }
            if (!hidden)
            {
                directoryClosedWidth = 0;
                MinimumSize = libraryMinimumSize;
            }
        }

        private void SendDirectoryLayout(int request = 0)
        {
            int reserve = 0;
            if (directoryHidden && !IsFullScreen)
                reserve = WindowState == FormWindowState.Maximized ? directoryWidth :
                    Math.Max(0, directoryWidth - directoryClosedWidth);
            Send(new { type = "player-directory-layout", request, reserve, viewportWidth = ClientSize.Width,
                maximized = WindowState == FormWindowState.Maximized });
        }

        protected override async void OnShown(EventArgs args)
        {
            base.OnShown(args);
            startup.Refresh();
            try
            {
                CoreWebView2Environment environment = await MakeEnvironment("library");
                if (IsDisposed) return;
                await library.EnsureCoreWebView2Async(environment);
                if (IsDisposed) return;
                var web = library.CoreWebView2;
                Desktop.RestrictSettings(web, true);
                MapLibraryOrigin(web, Desktop.LocalOrigin);
                string origin = Desktop.LocalOrigin;
                if (migrateLibrary)
                {
                    MapLibraryOrigin(web, Desktop.LegacyOrigin);
                    try { await PrepareLibraryMigration(web); }
                    catch (Exception)
                    {
                        if (IsDisposed) return;
                        // The old library stays usable if copying local storage fails.
                        origin = Desktop.LegacyOrigin;
                        markNewOrigin = false;
                    }
                }
                if (IsDisposed) return;
                web.NavigationStarting += delegate(object sender, CoreWebView2NavigationStartingEventArgs e)
                {
                    if (!Desktop.IsLocal(e.Uri)) e.Cancel = true;
                };
                web.NewWindowRequested += delegate(object sender, CoreWebView2NewWindowRequestedEventArgs e) { e.Handled = true; };
                web.ContainsFullScreenElementChanged += delegate { ChangeFullScreen(web.ContainsFullScreenElement); };
                web.WebMessageReceived += OnMessage;
                web.NavigationCompleted += delegate(object sender, CoreWebView2NavigationCompletedEventArgs e)
                {
                    if (!e.IsSuccess && e.WebErrorStatus != CoreWebView2WebErrorStatus.OperationCanceled) ReportLibraryLoadFailure();
                };
                web.Navigate(origin + "/index.html");
            }
            catch (Exception e)
            {
                if (IsDisposed) return;
                MessageBox.Show("无法初始化桌面窗口。请确认已安装 Microsoft Edge WebView2 Runtime，并重新启动。\n\n" + e.Message,
                    Text, MessageBoxButtons.OK, MessageBoxIcon.Warning);
                Close();
            }
        }

        private static void MapLibraryOrigin(CoreWebView2 web, string origin)
        {
            web.SetVirtualHostNameToFolderMapping(new Uri(origin).Host,
                Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "ui"), CoreWebView2HostResourceAccessKind.Deny);
        }

        private async Task PrepareLibraryMigration(CoreWebView2 web)
        {
            string url = Desktop.LegacyOrigin + "/storage-migration.html";
            var loaded = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
            EventHandler<CoreWebView2NavigationCompletedEventArgs> handler = delegate(object sender, CoreWebView2NavigationCompletedEventArgs args)
            {
                loaded.TrySetResult(args.IsSuccess);
            };
            web.NavigationCompleted += handler;
            try
            {
                web.Navigate(url);
                if (await Task.WhenAny(loaded.Task, Task.Delay(8000)) != loaded.Task || !await loaded.Task || web.Source != url)
                    throw new InvalidOperationException("无法读取旧版学习记录。");
            }
            finally { web.NavigationCompleted -= handler; }

            // WebView2 returns the value as JSON. Embed that string literal directly,
            // so large local notes are not limited by the desktop message serializer.
            string previous = await web.ExecuteScriptAsync("localStorage.getItem('zhike-v1')");
            if (previous == "null") return;
            if (string.IsNullOrEmpty(previous) || previous[0] != '"' || previous[previous.Length - 1] != '"')
                throw new InvalidOperationException("旧版学习记录格式不正确。");
            migrationScript = await web.AddScriptToExecuteOnDocumentCreatedAsync(
                "if (location.origin === '" + Desktop.LocalOrigin + "' && location.pathname === '/index.html') {" +
                "if (localStorage.getItem('zhike-v1') === null) localStorage.setItem('zhike-v1', " + previous + ");" +
                "window.zhikeStorageMigrated = true; }");
        }

        private void ReportLibraryLoadFailure()
        {
            if (IsDisposed || startup == null) return;
            BeginInvoke(new Action(delegate
            {
                if (IsDisposed || startup == null) return;
                MessageBox.Show("无法加载学习首页。请重新打开软件，或重新解压完整安装包。",
                    Text, MessageBoxButtons.OK, MessageBoxIcon.Warning);
                Close();
            }));
        }

        internal Task<CoreWebView2Environment> MakeEnvironment(string profileName)
        {
            return CoreWebView2Environment.CreateAsync(null, Path.Combine(profileRoot, profileName));
        }

        internal void Send(object message)
        {
            if (IsDisposed || library.CoreWebView2 == null || !Desktop.IsLocal(library.CoreWebView2.Source)) return;
            try { library.CoreWebView2.PostWebMessageAsJson(Desktop.Json.Serialize(message)); }
            catch (InvalidOperationException) { /* The window can close while a background request completes. */ }
        }

        private async void PromptLogin()
        {
            if (!changingAccount) await Login();
        }

        private async Task Login()
        {
            if (IsDisposed || !session.ShowLogin()) return;
            Send(new { type = "syncing" });
            await session.Sync(true);
        }

        private async Task ChangeAccount(bool switchAccount)
        {
            if (IsDisposed || changingAccount) return;
            changingAccount = accountRequested = true;
            try
            {
                CloseStudyShelves();
                CloseViewer();
                CloseSurface();
                await session.ClearLogin();
                Send(new { type = "account", state = "signed-out", reset = switchAccount ? "switch" : "logout" });
                // ShowDialog must run after WebView2 has returned from the callback completing ClearLogin.
                if (switchAccount && !IsDisposed) BeginInvoke(new Action(PromptLogin));
            }
            catch (Exception) { Send(new { type = "account-reset-failed" }); }
            finally { changingAccount = false; }
        }

        private async Task RevealLibrary()
        {
            if (startup != null)
            {
                var initialHome = startup;
                startup = null;
                initialHome.Dispose();
                library.Focus();
                if (markNewOrigin)
                {
                    markNewOrigin = false;
                    try { File.WriteAllText(originMarker, "2"); }
                    catch (IOException) { /* The next launch can retry without replacing newer records. */ }
                    catch (UnauthorizedAccessException) { }
                }
                // Give the foreground WebView a paint before opening the official session.
                await Task.Delay(150);
                if (IsDisposed || accountRequested) return;
            }
            accountRequested = true;
            await session.Sync(false);
        }

        private async void OnMessage(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            if (!Desktop.IsLocal(e.Source)) return;
            Dictionary<string, object> message;
            try { message = Desktop.Json.Deserialize<Dictionary<string, object>>(e.WebMessageAsJson); }
            catch (Exception) { return; }
            if (message == null) return;
            string type = Desktop.Field(message, "type");
            if (type == "live-reminder")
            {
                string notice = Desktop.Field(message, "text");
                if (!string.IsNullOrWhiteSpace(notice) && notice.Length <= 240) ShowLiveReminder(notice);
                return;
            }
            if (type == "library-ready")
            {
                if (migrationScript != null)
                {
                    library.CoreWebView2.RemoveScriptToExecuteOnDocumentCreated(migrationScript);
                    migrationScript = null;
                    object copied;
                    if (!message.TryGetValue("storageMigrated", out copied) || !Equals(copied, true))
                    {
                        markNewOrigin = false;
                        library.CoreWebView2.Navigate(Desktop.LegacyOrigin + "/index.html");
                        return;
                    }
                }
                CloseStudyShelves();
                if (playbackWindow)
                {
                    CloseSurface();
                    SetPlaybackWindow(null);
                }
                await RevealLibrary();
                return;
            }
            if (type == "library-load-failed")
            {
                ReportLibraryLoadFailure();
                return;
            }
            if (type == "player-window")
            {
                SetPlaybackWindow(Desktop.Field(message, "title"));
                return;
            }
            if (type == "player-window-drag")
            {
                BeginPlaybackDrag();
                return;
            }
            if (type == "player-window-command")
            {
                if (!playbackWindow || IsFullScreen) return;
                string command = Desktop.Field(message, "command");
                if (command == "minimize") WindowState = FormWindowState.Minimized;
                else if (command == "maximize")
                    WindowState = WindowState == FormWindowState.Maximized ? FormWindowState.Normal : FormWindowState.Maximized;
                else if (command == "close") BeginInvoke(new Action(Close));
                return;
            }
            if (type == "restore-maximized-window")
            {
                RestoreMaximizedWindow();
                return;
            }
            if (type == "player-directory")
            {
                double width, request;
                if (!playbackWindow || !Desktop.ReadNumber(message, "width", out width) ||
                    !Desktop.ReadNumber(message, "request", out request) ||
                    width < 100 || width > 1400 || request < 1 || request > int.MaxValue) return;
                SetDirectoryHidden(message.ContainsKey("hidden") && Equals(message["hidden"], true), (int)Math.Round(width));
                SendDirectoryLayout((int)request);
                return;
            }
            if (type == "login")
            {
                BeginInvoke(new Action(PromptLogin));
                return;
            }
            if (type == "sync")
            {
                accountRequested = true;
                if (!changingAccount) await session.Sync(!message.ContainsKey("background") || !Equals(message["background"], true));
                return;
            }
            if (type == "account-reset")
            {
                await ChangeAccount(message.ContainsKey("switchAccount") && Equals(message["switchAccount"], true));
                return;
            }
            string token = Desktop.Field(message, "token");
            if (type == "study-shelf-open")
            {
                string tab = Desktop.Field(message, "tab");
                Guid id;
                if (changingAccount || !Guid.TryParse(token, out id) || (tab != "learn" && tab != "exam" && tab != "media")) return;
                if (studyShelves.ContainsKey(token) || studyShelves.Count >= 3) return;
                var shelf = new StudyShelfPanel(this, session, token, tab);
                studyShelves.Add(token, shelf);
                Controls.Add(shelf);
                await shelf.Initialize();
                return;
            }
            if (type == "study-shelf-layout" || type == "study-shelf-hide" || type == "study-shelf-close" || type == "study-shelf-back")
            {
                StudyShelfPanel shelf;
                if (token == null || !studyShelves.TryGetValue(token, out shelf)) return;
                if (type == "study-shelf-layout") shelf.UpdateLayout(message);
                else if (type == "study-shelf-back") shelf.BackToList();
                else if (type == "study-shelf-hide") shelf.Park();
                else CloseStudyShelf(token, shelf);
                return;
            }
            if (type == "player-layout" || type == "player-settings-menu" || type == "player-command" || type == "player-close" ||
                type == "player-material" || type == "player-materials" || type == "player-chat-send" || type == "player-chat-history")
            {
                if (surface == null || surface.Token != token) return;
                if (type == "player-layout") surface.UpdateLayout(message);
                else if (type == "player-settings-menu") surface.UpdateSettingsMenu(message);
                else if (type == "player-close") CloseSurface();
                else if (type == "player-material") await surface.OpenMaterial(Desktop.Field(message, "file"));
                else if (type == "player-materials") await surface.RefreshMaterials();
                else if (type == "player-chat-send") await surface.SendLiveChat(Desktop.Field(message, "id"), Desktop.Field(message, "text"));
                else if (type == "player-chat-history") await surface.LoadEarlierChat();
                else
                {
                    string command = Desktop.Field(message, "command");
                    double value;
                    Desktop.ReadNumber(message, "value", out value);
                    if (command == "fullscreen")
                    {
                        await surface.SetFullscreen(value == 1, Desktop.Field(message, "markup"));
                    }
                    else if (command == "fullscreen-chat") surface.SetFullscreenChat(value == 1);
                    else if (command == "focus") library.Focus();
                    else await surface.Command(command, value, Desktop.Field(message, "value"));
                }
                return;
            }
            Uri uri;
            if (!Desktop.IsOfficial(Desktop.Field(message, "url"), out uri)) return;
            if (type == "course-agreement" && uri.AbsolutePath.Contains("/payment-agreement/"))
            {
                Desktop.OpenBrowser(uri);
                return;
            }
            if (type == "catalog")
            {
                string course = Desktop.Field(message, "course");
                bool calendar = message.ContainsKey("calendar") && Equals(message["calendar"], true);
                if (!changingAccount && !string.IsNullOrWhiteSpace(course)) await session.Catalog(uri, course, !calendar);
                return;
            }
            if (type == "open-player")
            {
                Guid id;
                if (!Guid.TryParse(token, out id)) return;
                bool fullscreen = message.ContainsKey("fullscreen") && Equals(message["fullscreen"], true);
                foreach (var shelf in studyShelves.Values) shelf.Park();
                CloseViewer();
                double resume, volume, rate;
                if (!Desktop.ReadNumber(message, "position", out resume) || resume < 0) resume = -1;
                if (!Desktop.ReadNumber(message, "volume", out volume) || volume < 0 || volume > 1) volume = 1;
                if (!Desktop.ReadNumber(message, "rate", out rate) || rate < 0.5 || rate > 2) rate = 1;
                string quality = Desktop.Field(message, "quality");
                if (quality != null && quality.Length > 40) quality = null;
                bool muted = message.ContainsKey("muted") && Equals(message["muted"], true);
                bool live = message.ContainsKey("live") && Equals(message["live"], true);
                bool replay = message.ContainsKey("replay") && Equals(message["replay"], true);
                if (surface == null)
                {
                    surface = new PlaybackSurface(this, session) { Size = ClientSize };
                    Controls.Add(surface);
                }
                bool autoplay = !message.ContainsKey("autoplay") || !Equals(message["autoplay"], false);
                bool fullscreenChat = message.ContainsKey("fullscreenChat") && Equals(message["fullscreenChat"], true);
                await surface.OpenLesson(uri, token, live, replay, resume, volume, rate, muted, quality, fullscreen, Desktop.Field(message, "markup"), autoplay, fullscreenChat);
                return;
            }
            if (type != "open") return;
            string title = Desktop.Field(message, "title") ?? "知乎知学堂";
            string lesson = Desktop.Field(message, "lesson");
            double position;
            Desktop.ReadNumber(message, "position", out position);
            foreach (var shelf in studyShelves.Values) shelf.Park();
            CloseSurface();
            CloseViewer();
            bool isLesson = message.ContainsKey("isLesson") && Equals(message["isLesson"], true);
            viewer = new CoursePanel(this, session, uri, title, lesson, Math.Max(0, position), isLesson);
            Controls.Add(viewer);
            viewer.BringToFront();
            viewer.Show();
            await viewer.Initialize();
        }

        internal void SetPlayerFullScreen(bool enabled) { ChangeFullScreen(enabled); }

        private void ShowLiveReminder(string notice)
        {
            if (ActiveForm == this) return;
            if (liveNotification == null)
            {
                liveNotification = new NotifyIcon { Icon = Icon ?? SystemIcons.Information, Text = Desktop.AppName };
                liveNotificationTimer = new Timer { Interval = 15000 };
                liveNotificationTimer.Tick += delegate
                {
                    liveNotificationTimer.Stop();
                    liveNotification.Visible = false;
                };
            }
            liveNotification.Visible = true;
            liveNotification.ShowBalloonTip(10000, Desktop.AppName + " · 直播提醒", notice, ToolTipIcon.Info);
            liveNotificationTimer.Stop();
            liveNotificationTimer.Start();
        }

        protected override void OnFormClosed(FormClosedEventArgs e)
        {
            if (liveNotificationTimer != null) liveNotificationTimer.Dispose();
            if (liveNotification != null) liveNotification.Dispose();
            base.OnFormClosed(e);
        }

        private void CloseStudyShelf(string token, StudyShelfPanel shelf)
        {
            studyShelves.Remove(token);
            Controls.Remove(shelf);
            shelf.Dispose();
        }

        private void CloseStudyShelves()
        {
            foreach (var token in new List<string>(studyShelves.Keys)) CloseStudyShelf(token, studyShelves[token]);
        }

        internal void EndPlayerForLogin()
        {
            CloseSurface();
            BeginInvoke(new Action(PromptLogin));
        }

        private void CloseSurface(bool keepFullscreen = false)
        {
            if (surface == null) return;
            if (!keepFullscreen) ChangeFullScreen(false);
            PlaybackSurface current = surface;
            surface = null;
            Controls.Remove(current);
            current.Dispose();
            library.Focus();
        }

        internal void CloseViewer(bool requestLogin = false)
        {
            if (viewer == null) return;
            SetPlayerFullScreen(false);
            CoursePanel current = viewer;
            viewer = null;
            Controls.Remove(current);
            current.Dispose();
            library.Focus();
            Send(new { type = "viewer-closed", login = requestLogin });
            if (requestLogin) BeginInvoke(new Action(PromptLogin));
        }
    }

    internal sealed class CoursePanel : UserControl
    {
        private readonly LibraryWindow library;
        private readonly ZhihuSession session;
        private readonly Uri initial;
        private readonly string lesson;
        private readonly double resumePosition;
        private readonly bool isLesson;
        private readonly WebView2 browser = new WebView2 { Dock = DockStyle.Fill };
        private readonly FlowLayoutPanel toolbar = new FlowLayoutPanel
        {
            Dock = DockStyle.Top, Height = 47, BackColor = Color.White,
            Padding = new Padding(9, 5, 0, 0), WrapContents = false
        };
        private readonly Label notice = new Label { Dock = DockStyle.Bottom, Height = 26, Padding = new Padding(10, 4, 4, 2),
            ForeColor = Color.FromArgb(54, 75, 106), BackColor = Color.FromArgb(236, 244, 254), Visible = false };
        private readonly Timer timer = new Timer { Interval = 2100 };
        private Uri lastTrusted;
        private bool polling;
        private bool attemptedResume;
        private double lastPosition = -1;
        private double lastDuration;

        internal CoursePanel(LibraryWindow library, ZhihuSession session, Uri uri, string title, string lesson, double resumePosition, bool isLesson)
        {
            this.library = library;
            this.session = session;
            initial = uri;
            lastTrusted = uri;
            this.lesson = lesson;
            this.resumePosition = resumePosition;
            this.isLesson = isLesson;
            Dock = DockStyle.Fill;
            BackColor = Color.White;
            AddControl("‹ 返回课程", 102, delegate { library.CloseViewer(); });
            if (isLesson) AddControl("定位播放器", 97, async delegate { await FocusPlayer(true); });
            AddControl("刷新", 56, delegate { if (browser.CoreWebView2 != null) browser.Reload(); });
            AddControl("在浏览器打开", 118, delegate { Desktop.OpenBrowser(lastTrusted); });
            toolbar.Controls.Add(new Label { Text = title, ForeColor = Color.FromArgb(47, 68, 98), AutoSize = false,
                AutoEllipsis = true, Width = 270, Height = 32, TextAlign = ContentAlignment.MiddleLeft, Padding = new Padding(7, 0, 0, 0) });
            Controls.Add(browser);
            browser.KeyDown += library.RestoreWindowOnEscape;
            Controls.Add(notice);
            Controls.Add(toolbar);
            timer.Tick += delegate { UpdateProgress(); };
        }

        private void AddControl(string label, int width, Action clicked)
        {
            var button = new Button { Text = label, Width = width, Height = 32, FlatStyle = FlatStyle.Flat,
                ForeColor = Color.FromArgb(33, 57, 91), BackColor = Color.White };
            button.FlatAppearance.BorderColor = Color.FromArgb(213, 226, 243);
            button.Click += delegate { clicked(); };
            toolbar.Controls.Add(button);
        }

        private void ShowNotice(string text)
        {
            notice.Text = text;
            notice.Visible = true;
        }

        internal async Task Initialize()
        {
            try
            {
                CoreWebView2Environment environment = await session.Environment();
                if (IsDisposed) return;
                await browser.EnsureCoreWebView2Async(environment);
                if (IsDisposed) return;
                var web = browser.CoreWebView2;
                Desktop.RestrictSettings(web, false);
                web.NavigationStarting += delegate(object sender, CoreWebView2NavigationStartingEventArgs e)
                {
                    Uri uri;
                    if (Desktop.IsOfficial(e.Uri, out uri))
                    {
                        if (uri.AbsolutePath.StartsWith("/signin", StringComparison.Ordinal))
                        {
                            e.Cancel = true;
                            BeginInvoke(new Action(delegate { if (!IsDisposed) library.CloseViewer(true); }));
                        }
                    }
                    else
                    {
                        e.Cancel = true;
                        ShowNotice("此页面需要外部浏览器。可使用上方按钮从当前知乎页面继续。");
                    }
                };
                web.SourceChanged += delegate
                {
                    Uri uri;
                    if (Desktop.IsOfficial(web.Source, out uri)) lastTrusted = uri;
                };
                web.NewWindowRequested += delegate(object sender, CoreWebView2NewWindowRequestedEventArgs e)
                {
                    e.Handled = true;
                    Uri uri;
                    if (e.IsUserInitiated && Desktop.IsOfficial(e.Uri, out uri)) web.Navigate(uri.AbsoluteUri);
                    else if (e.IsUserInitiated) ShowNotice("此链接需要外部浏览器。可使用上方按钮从当前知乎页面继续。");
                };
                web.NavigationCompleted += async delegate(object sender, CoreWebView2NavigationCompletedEventArgs e)
                {
                    if (e.IsSuccess)
                    {
                        notice.Visible = false;
                        if (isLesson)
                        {
                            for (int attempt = 0; attempt < 5 && !IsDisposed; attempt++)
                            {
                                if (await FocusPlayer(false)) break;
                                await Task.Delay(650);
                            }
                        }
                        return;
                    }
                    if (e.WebErrorStatus != CoreWebView2WebErrorStatus.OperationCanceled)
                        ShowNotice("页面加载失败。可刷新，或使用上方按钮在浏览器打开。");
                };
                web.ContainsFullScreenElementChanged += delegate
                {
                    bool enabled = web.ContainsFullScreenElement;
                    toolbar.Visible = !enabled;
                    if (!IsDisposed) library.SetPlayerFullScreen(enabled);
                };
                web.Navigate(initial.AbsoluteUri);
                if (lesson != null) timer.Start();
            }
            catch (Exception)
            {
                if (!IsDisposed) ShowNotice("课程播放器未能启动，请刷新，或在浏览器打开。");
            }
        }

        private async Task<bool> FocusPlayer(bool announce)
        {
            if (IsDisposed || browser.CoreWebView2 == null) return false;
            try
            {
                if (Equals(await session.ReadPage(browser.CoreWebView2, "focus"), true)) return true;
            }
            catch (Exception) { }
            if (announce && !IsDisposed) ShowNotice("等待官方播放器加载后，再试一次。");
            return false;
        }

        private async void UpdateProgress()
        {
            if (polling || IsDisposed || browser.CoreWebView2 == null) return;
            Uri current;
            if (!Desktop.IsOfficial(browser.CoreWebView2.Source, out current)
                || !string.Equals(initial.GetLeftPart(UriPartial.Query), current.GetLeftPart(UriPartial.Query), StringComparison.Ordinal)) return;
            polling = true;
            try
            {
                // Read only a standard, visible video on the opened lesson page.
                // Leave cross-origin frames, accounts and platform-managed progress to the official player.
                string expected = Desktop.Json.Serialize(initial.GetLeftPart(UriPartial.Query));
                string resume = (!attemptedResume ? resumePosition : 0).ToString("R", CultureInfo.InvariantCulture);
                string script = "(function(){if(location.href.split('#')[0]!==" + expected + ")return null;"
                    + "const videos=[...document.querySelectorAll('video')].filter(v=>v.clientWidth>=220&&v.clientHeight>=120"
                    + "&&Number.isFinite(v.duration)&&v.duration>5&&getComputedStyle(v).visibility==='visible');"
                    + "if(videos.length!==1)return null;const v=videos[0];const saved=" + resume + ";"
                    + "if(v.currentTime>0.15&&v.currentTime<2&&saved>2&&saved<v.duration-1&&v.seekable.length"
                    + "&&saved>=v.seekable.start(0)&&saved<=v.seekable.end(v.seekable.length-1))v.currentTime=saved;"
                    + "return v.currentTime>0.15?{position:v.currentTime,duration:v.duration}:null;})()";
                string result = await browser.CoreWebView2.ExecuteScriptAsync(script);
                if (IsDisposed || result == "null") return;
                var playback = Desktop.Json.Deserialize<Dictionary<string, object>>(result);
                double position, duration;
                if (playback == null || !Desktop.ReadNumber(playback, "position", out position)
                    || !Desktop.ReadNumber(playback, "duration", out duration) || position < 0 || position > duration) return;
                attemptedResume = true;
                if (Math.Abs(lastPosition - position) < 0.5 && lastDuration == duration) return;
                lastPosition = position;
                lastDuration = duration;
                library.Send(new { type = "progress", lesson = lesson, position = position, duration = duration });
            }
            catch (Exception) { /* Navigation and player disposal can interrupt a sample. */ }
            finally { polling = false; }
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing) timer.Dispose();
            base.Dispose(disposing);
        }
    }
}
