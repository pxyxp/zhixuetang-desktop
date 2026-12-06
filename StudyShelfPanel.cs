using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Zhike
{
    internal sealed class StudyShelfPanel : Panel
    {
        private readonly LibraryWindow owner;
        private readonly ZhihuSession session;
        private readonly string tab;
        private readonly string center;
        private readonly WebView2 browser = new WebView2 { DefaultBackgroundColor = Color.White };
        private CoreWebView2 web;
        private Rectangle frame;
        private ulong navigation;
        private bool ready;
        private bool detail;
        internal string Token { get; private set; }

        internal StudyShelfPanel(LibraryWindow owner, ZhihuSession session, string token, string tab)
        {
            this.owner = owner;
            this.session = session;
            this.tab = tab;
            Token = token;
            center = "https://www.zhihu.com" + ZhihuSession.CenterPath + "?type=" + tab;
            BackColor = Color.White;
            Visible = false;
            Controls.Add(browser);
            browser.KeyDown += owner.RestoreWindowOnEscape;
        }

        internal async Task Initialize()
        {
            try
            {
                var environment = await session.Environment();
                if (IsDisposed) return;
                await browser.EnsureCoreWebView2Async(environment);
                if (IsDisposed) return;
                web = browser.CoreWebView2;
                Desktop.RestrictSettings(web, true);
                web.Settings.AreDefaultContextMenusEnabled = false;
                web.Settings.AreBrowserAcceleratorKeysEnabled = false;
                web.NavigationStarting += OnNavigationStarting;
                web.NavigationCompleted += OnNavigationCompleted;
                web.NewWindowRequested += OnNewWindow;
                web.DownloadStarting += OnDownload;
                web.WebMessageReceived += OnShelfMessage;
                await web.AddScriptToExecuteOnDocumentCreatedAsync("if (window === top && location.origin === 'https://www.zhihu.com' && location.pathname === " +
                    Desktop.Json.Serialize(ZhihuSession.CenterPath) + ") sessionStorage.setItem('courseRecordDefaultActiveKey', " +
                    Desktop.Json.Serialize(tab) + ");");
                if (!IsDisposed) web.Navigate(center);
            }
            catch (Exception) { Publish("unavailable"); }
        }

        private static bool IsCenter(Uri uri)
        {
            return uri.Host == "www.zhihu.com" && uri.AbsolutePath.TrimEnd('/') == ZhihuSession.CenterPath;
        }

        private static bool IsLogin(Uri uri)
        {
            return uri.AbsolutePath.StartsWith("/signin", StringComparison.Ordinal) ||
                uri.AbsolutePath.StartsWith("/account/login", StringComparison.Ordinal);
        }

        private void OnNavigationStarting(object sender, CoreWebView2NavigationStartingEventArgs e)
        {
            Uri uri;
            if (!Desktop.IsOfficial(e.Uri, out uri)) { e.Cancel = true; return; }
            navigation = e.NavigationId;
            if (IsLogin(uri))
            {
                e.Cancel = true;
                Publish("signed-out");
                return;
            }
            detail = !IsCenter(uri);
            Publish("loading");
        }

        private async void OnNavigationCompleted(object sender, CoreWebView2NavigationCompletedEventArgs e)
        {
            if (IsDisposed || e.NavigationId != navigation) return;
            if (!e.IsSuccess)
            {
                if (e.WebErrorStatus != CoreWebView2WebErrorStatus.OperationCanceled) Publish("unavailable");
                return;
            }
            try
            {
                if (detail)
                {
                    await session.ReadPage(web, "study-shelf-events");
                    if (e.NavigationId == navigation) Publish("ready");
                    return;
                }
                for (int attempt = 0; attempt < 28 && !IsDisposed && e.NavigationId == navigation; attempt++)
                {
                    string state = await session.ReadPage(web, "study-shelf", tab) as string;
                    if (IsDisposed || e.NavigationId != navigation) return;
                    if (state != null) { Publish(state); return; }
                    await Task.Delay(350);
                }
            }
            catch (Exception) { /* A navigation or tab change may interrupt script execution. */ }
            if (e.NavigationId == navigation) Publish("unavailable");
        }

        private void OnShelfMessage(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            Uri source, current;
            if (IsDisposed || !Desktop.IsOfficial(e.Source, out source) || !Desktop.IsOfficial(web.Source, out current) || source != current) return;
            Dictionary<string, object> message;
            try { message = Desktop.Json.Deserialize<Dictionary<string, object>>(e.WebMessageAsJson); }
            catch (Exception) { return; }
            if (message == null) return;
            string type = Desktop.Field(message, "type");
            double value;
            if (type == "study-shelf-height" && !detail && Desktop.ReadNumber(message, "height", out value) && value > 0 && value <= 100000)
                owner.Send(new { type, token = Token, height = value });
            if (type == "study-shelf-wheel" && ready && Desktop.ReadNumber(message, "delta", out value) && Math.Abs(value) <= 1600)
                owner.Send(new { type, token = Token, delta = value });
        }

        private void OnNewWindow(object sender, CoreWebView2NewWindowRequestedEventArgs e)
        {
            e.Handled = true;
            Uri uri;
            if (!Desktop.IsOfficial(e.Uri, out uri)) return;
            bool practice = tab == "exam" && (uri.AbsolutePath.StartsWith("/exam-webapp/", StringComparison.Ordinal) ||
                uri.AbsolutePath.StartsWith("/zxt/question_bank/", StringComparison.Ordinal));
            Uri current;
            bool learning = tab == "learn" && Desktop.IsOfficial(web.Source, out current) && IsCenter(current) &&
                (uri.AbsolutePath.StartsWith("/education/", StringComparison.Ordinal) ||
                 uri.AbsolutePath.StartsWith("/xen/market/", StringComparison.Ordinal) ||
                 uri.AbsolutePath.StartsWith("/p/", StringComparison.Ordinal) ||
                 uri.AbsolutePath.StartsWith("/question/", StringComparison.Ordinal));
            if (!(e.IsUserInitiated || practice || learning)) return;
            owner.BeginInvoke(new Action(delegate { if (!IsDisposed) web.Navigate(uri.AbsoluteUri); }));
        }

        private void OnDownload(object sender, CoreWebView2DownloadStartingEventArgs e)
        {
            string source = e.DownloadOperation.Uri ?? "";
            Uri uri, current;
            bool blob = source.StartsWith("blob:", StringComparison.Ordinal);
            if (tab != "media" || !Desktop.IsOfficial(web.Source, out current) ||
                !Desktop.IsOfficial(blob ? source.Substring(5) : source, out uri) ||
                (blob && uri.GetLeftPart(UriPartial.Authority) != current.GetLeftPart(UriPartial.Authority)))
            {
                e.Cancel = true;
                return;
            }
            e.Handled = true;
            var deferral = e.GetDeferral();
            owner.BeginInvoke(new Action(delegate
            {
                try
                {
                    if (IsDisposed) { e.Cancel = true; return; }
                    using (var dialog = new SaveFileDialog { Title = "保存学习资料", FileName = Path.GetFileName(e.ResultFilePath), AddExtension = false })
                    {
                        if (dialog.ShowDialog(owner) == DialogResult.OK) e.ResultFilePath = dialog.FileName;
                        else e.Cancel = true;
                    }
                }
                catch (Exception) { e.Cancel = true; }
                finally { deferral.Complete(); }
            }));
        }

        internal void BackToList()
        {
            if (web != null && !IsDisposed) web.Navigate(center);
        }

        internal async void Park()
        {
            bool pauseMedia = detail && ready && Visible && web != null;
            frame = Rectangle.Empty;
            Hide();
            if (!pauseMedia) return;
            try { await web.ExecuteScriptAsync("document.querySelectorAll('video,audio').forEach(media => media.pause());"); }
            catch (Exception) { /* Navigation or disposal may finish first. */ }
        }

        internal void UpdateLayout(Dictionary<string, object> message)
        {
            double x, y, width, height, viewportWidth, viewportHeight;
            if (!Desktop.ReadNumber(message, "viewportWidth", out viewportWidth) ||
                !Desktop.ReadNumber(message, "viewportHeight", out viewportHeight) ||
                (owner.WindowState != FormWindowState.Minimized &&
                    (Math.Abs(owner.ClientSize.Width - viewportWidth) > 2 || Math.Abs(owner.ClientSize.Height - viewportHeight) > 2)) ||
                !Desktop.ReadNumber(message, "x", out x) || !Desktop.ReadNumber(message, "y", out y) ||
                !Desktop.ReadNumber(message, "width", out width) || !Desktop.ReadNumber(message, "height", out height) ||
                Math.Abs(x) > 32768 || Math.Abs(y) > 32768 || width < 0 || height < 0 || width > 16384 || height > 16384) return;
            frame = new Rectangle((int)Math.Round(x), (int)Math.Round(y), (int)Math.Round(width), (int)Math.Round(height));
            Place();
        }

        internal void Place()
        {
            Rectangle clip = Rectangle.Intersect(frame, owner.ClientRectangle);
            if (!ready || clip.Width < 2 || clip.Height < 2) { Hide(); return; }
            Bounds = clip;
            browser.Bounds = new Rectangle(frame.X - clip.X, frame.Y - clip.Y, frame.Width, frame.Height);
            Show();
            BringToFront();
        }

        private void Publish(string state)
        {
            if (IsDisposed) return;
            ready = state == "ready";
            Place();
            owner.Send(new { type = "study-shelf-state", token = Token, state, detail });
        }
    }
}
