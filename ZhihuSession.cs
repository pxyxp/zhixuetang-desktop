using System;
using System.Collections;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Zhike
{
    internal sealed class ZhihuSession
    {
        internal const string Center = "https://www.zhihu.com/education/zhixuetang/learning-center?type=purchased";
        internal const string CenterPath = "/education/zhixuetang/learning-center";
        private static readonly string SignIn = "https://www.zhihu.com/signin?next=" + Uri.EscapeDataString(CenterPath + "?type=purchased");
        private static readonly string EducationSignIn = "https://www.zhihu.com/education/signin?merchantId=1&next=" + Uri.EscapeDataString(Center);
        private const int CalendarParallelism = 3;
        private readonly LibraryWindow owner;
        private readonly SemaphoreSlim requests = new SemaphoreSlim(1);
        private readonly SemaphoreSlim calendarRequests = new SemaphoreSlim(CalendarParallelism);
        private readonly Stack<WebView2> idleCalendars = new Stack<WebView2>();
        private CancellationTokenSource requestCycle = new CancellationTokenSource();
        private WebView2 background;
        private Task<CoreWebView2Environment> environment;
        private LoginWindow login;
        private string adapter;

        internal ZhihuSession(LibraryWindow owner)
        {
            this.owner = owner;
        }

        internal Task<CoreWebView2Environment> Environment()
        {
            if (environment == null || environment.IsFaulted) environment = owner.MakeEnvironment("official");
            return environment;
        }

        internal async Task<object> ReadPage(CoreWebView2 web, string operation, string argument = null,
            CancellationToken token = default(CancellationToken))
        {
            token.ThrowIfCancellationRequested();
            if (adapter == null) adapter = File.ReadAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "ui", "zhihu.js"));
            var query = web.ExecuteScriptAsync("(" + adapter + ")(" + Desktop.Json.Serialize(operation) + "," + Desktop.Json.Serialize(argument) + ")");
            if (token.CanBeCanceled)
            {
                var canceled = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
                using (token.Register(() => canceled.TrySetResult(true))) await Task.WhenAny(query, canceled.Task);
                token.ThrowIfCancellationRequested();
            }
            return Desktop.Json.DeserializeObject(await query);
        }

        private WebView2 CreateBackground()
        {
            var view = new WebView2 { Size = new Size(1200, 740), Location = Point.Empty, TabStop = false };
            owner.Controls.Add(view);
            view.SendToBack();
            return view;
        }

        private Task<CoreWebView2> Background()
        {
            if (background == null) background = CreateBackground();
            return InitializeBackground(background);
        }

        private async Task<CoreWebView2> InitializeBackground(WebView2 view)
        {
            if (view.CoreWebView2 != null) return view.CoreWebView2;
            var profile = await Environment();
            if (owner.IsDisposed) throw new ObjectDisposedException("LibraryWindow");
            await view.EnsureCoreWebView2Async(profile);
            var web = view.CoreWebView2;
            Desktop.RestrictSettings(web, false);
            web.NavigationStarting += delegate(object sender, CoreWebView2NavigationStartingEventArgs e)
            {
                Uri uri;
                if (e.Uri != "about:blank" && !Desktop.IsOfficial(e.Uri, out uri)) e.Cancel = true;
            };
            web.NewWindowRequested += delegate(object sender, CoreWebView2NewWindowRequestedEventArgs e) { e.Handled = true; };
            web.DownloadStarting += delegate(object sender, CoreWebView2DownloadStartingEventArgs e) { e.Cancel = true; };
            return web;
        }

        internal static List<Dictionary<string, object>> Rows(Dictionary<string, object> values, string field)
        {
            object list;
            if (values == null || !values.TryGetValue(field, out list) || !(list is IEnumerable)) return new List<Dictionary<string, object>>();
            return ((IEnumerable)list).OfType<Dictionary<string, object>>().ToList();
        }

        private static bool Flag(Dictionary<string, object> values, string name)
        {
            object value;
            return values != null && values.TryGetValue(name, out value) && value is bool && (bool)value;
        }

        private static int ExperienceCount(Dictionary<string, object> snapshot, int section)
        {
            object value;
            if (snapshot == null || !snapshot.TryGetValue("experience", out value)) return 0;
            var counts = value as IList;
            return counts != null && section < counts.Count && counts[section] is int ? (int)counts[section] : 0;
        }

        private static void Collect(Dictionary<string, Dictionary<string, object>> collected, Dictionary<string, object> snapshot)
        {
            foreach (var row in Rows(snapshot, "cards"))
            {
                Uri url;
                string title = Desktop.Field(row, "title");
                if (!Desktop.IsOfficial(Desktop.Field(row, "url"), out url) || string.IsNullOrWhiteSpace(title)) continue;
                Dictionary<string, object> previous;
                if (collected.TryGetValue(url.AbsoluteUri, out previous) && !string.IsNullOrEmpty(Desktop.Field(previous, "category")))
                    row["category"] = Desktop.Field(previous, "category");
                collected[url.AbsoluteUri] = row;
            }
        }

        private static void ReadDetails(Dictionary<string, object> detail, Dictionary<string, object> snapshot)
        {
            object value;
            if (snapshot == null || !snapshot.TryGetValue("detail", out value)) return;
            var fields = value as Dictionary<string, object>;
            if (fields == null) return;
            foreach (var field in fields)
            {
                if (detail.ContainsKey(field.Key) || field.Value == null) continue;
                var text = field.Value as string;
                var list = field.Value as IList;
                if ((text != null && string.IsNullOrWhiteSpace(text)) || (list != null && list.Count == 0)) continue;
                detail[field.Key] = field.Value;
            }
        }

        internal static bool IsLiveRoom(Uri uri)
        {
            return Regex.IsMatch(uri.AbsolutePath, @"^/(education/web/live-student/\d+|xen/training/live/room/\d+/\d+)/?$");
        }

        internal static bool IsReplayPage(Uri uri)
        {
            return Regex.IsMatch(uri.AbsolutePath, @"^/(education/web/live-record|education/web/live-replay|xen/market/training/training-video|xen/training/live/(replay|record))/[^/]+");
        }

        private static async Task Navigate(CoreWebView2 web, string url, int timeout = 17000,
            CancellationToken token = default(CancellationToken), bool domReady = false)
        {
            token.ThrowIfCancellationRequested();
            var complete = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
            ulong? navigationId = null;
            EventHandler<CoreWebView2NavigationStartingEventArgs> started = delegate(object sender, CoreWebView2NavigationStartingEventArgs e)
            {
                if (!navigationId.HasValue && e.Uri == url) navigationId = e.NavigationId;
            };
            EventHandler<CoreWebView2NavigationCompletedEventArgs> callback = delegate(object sender, CoreWebView2NavigationCompletedEventArgs e)
            {
                if (navigationId != e.NavigationId) return;
                if (e.IsSuccess) complete.TrySetResult(true);
                else if (e.WebErrorStatus != CoreWebView2WebErrorStatus.OperationCanceled) complete.TrySetResult(false);
            };
            EventHandler<CoreWebView2DOMContentLoadedEventArgs> loaded = delegate(object sender, CoreWebView2DOMContentLoadedEventArgs e)
            {
                if (navigationId == e.NavigationId) complete.TrySetResult(true);
            };
            web.NavigationStarting += started;
            web.NavigationCompleted += callback;
            if (domReady) web.DOMContentLoaded += loaded;
            try
            {
                using (var timeoutSource = CancellationTokenSource.CreateLinkedTokenSource(token))
                {
                    web.Navigate(url);
                    var result = await Task.WhenAny(complete.Task, Task.Delay(timeout, timeoutSource.Token));
                    token.ThrowIfCancellationRequested();
                    timeoutSource.Cancel();
                    if (result != complete.Task || !await complete.Task) throw new InvalidOperationException("知乎页面加载失败。");
                }
            }
            finally
            {
                web.NavigationStarting -= started;
                web.NavigationCompleted -= callback;
                if (domReady) web.DOMContentLoaded -= loaded;
            }
        }

        internal bool ShowLogin()
        {
            if (login != null && !login.IsDisposed) { login.Activate(); return false; }
            login = new LoginWindow(this, SignIn, EducationSignIn) { Icon = owner.Icon };
            try { login.ShowDialog(owner); return login.Completed; }
            finally { login.Dispose(); login = null; }
        }

        internal async Task ClearLogin()
        {
            var previous = requestCycle;
            requestCycle = new CancellationTokenSource();
            previous.Cancel();
            await requests.WaitAsync();
            int parkedCalendars = 0;
            try
            {
                while (parkedCalendars < CalendarParallelism)
                {
                    await calendarRequests.WaitAsync();
                    parkedCalendars++;
                }
                while (idleCalendars.Count > 0) idleCalendars.Pop().Dispose();
                var web = await Background();
                web.Stop();
                if (web.Source != "about:blank") await Navigate(web, "about:blank", 5000);
                await web.Profile.ClearBrowsingDataAsync(CoreWebView2BrowsingDataKinds.Cookies | CoreWebView2BrowsingDataKinds.AllDomStorage);
            }
            finally
            {
                if (parkedCalendars > 0) calendarRequests.Release(parkedCalendars);
                requests.Release();
                previous.Dispose();
            }
        }

        internal async Task Sync(bool announce)
        {
            if (owner.IsDisposed) return;
            var token = requestCycle.Token;
            try { await requests.WaitAsync(token); }
            catch (OperationCanceledException) { return; }
            try
            {
                var web = await Background();
                await Navigate(web, Center, token: token, domReady: true);
                var collected = new Dictionary<string, Dictionary<string, object>>(StringComparer.Ordinal);
                string previousPage = null;
                bool partial = false;
                Dictionary<string, object> latest = null;
                for (int page = 0; page < 40; page++)
                {
                    Dictionary<string, object> snapshot = null;
                    for (int retry = 0; retry < 18; retry++)
                    {
                        var candidate = await ReadPage(web, "account", token: token) as Dictionary<string, object>;
                        if (candidate != null)
                        {
                            string state = Desktop.Field(candidate, "state");
                            if (state == "signed-out")
                            {
                                owner.Send(new { type = "account", state = "signed-out", announce = announce });
                                return;
                            }
                            if (state == "signed-in" && Desktop.Field(candidate, "page") != previousPage &&
                                (Rows(candidate, "cards").Count > 0 || Flag(candidate, "empty")))
                            {
                                snapshot = candidate;
                                break;
                            }
                        }
                        await Task.Delay(450, token);
                    }
                    if (snapshot == null)
                    {
                        if (collected.Count == 0) throw new InvalidOperationException("没有读到可识别的已购列表。");
                        partial = true;
                        break;
                    }
                    latest = snapshot;
                    Collect(collected, snapshot);
                    if (!Flag(snapshot, "more")) break;
                    if (page == 39 || !Equals(await ReadPage(web, "next-account", token: token), true) ||
                        string.IsNullOrEmpty(Desktop.Field(snapshot, "page")))
                    {
                        partial = true;
                        break;
                    }
                    previousPage = Desktop.Field(snapshot, "page");
                    await Task.Delay(420, token);
                }
                for (int section = 0; section < 2; section++)
                {
                    int count = ExperienceCount(latest, section);
                    if (count < 10) continue;
                    for (int attempt = 0; attempt < 12; attempt++)
                    {
                        if (!Equals(await ReadPage(web, "scroll-account-" + section, token: token), true)) break;
                        await Task.Delay(1050, token);
                        var candidate = await ReadPage(web, "account", token: token) as Dictionary<string, object>;
                        if (candidate == null || Desktop.Field(candidate, "state") != "signed-in")
                        {
                            partial = true;
                            break;
                        }
                        int now = ExperienceCount(candidate, section);
                        latest = candidate;
                        Collect(collected, candidate);
                        if (now <= count) break;
                        count = now;
                        if (attempt == 11) partial = true;
                    }
                }
                object profile = null;
                if (latest != null) latest.TryGetValue("profile", out profile);
                owner.Send(new { type = "account", state = "signed-in", announce = announce, cards = collected.Values.ToArray(), partial = partial, profile = profile });
            }
            catch (OperationCanceledException) { }
            catch (Exception)
            {
                owner.Send(new { type = "account", state = "unavailable", announce = announce });
            }
            finally { requests.Release(); }
        }

        internal async Task Catalog(Uri url, string course, bool calendar)
        {
            var token = requestCycle.Token;
            var gate = calendar ? calendarRequests : requests;
            try { await gate.WaitAsync(token); }
            catch (OperationCanceledException) { return; }
            Dictionary<string, object> result = null;
            var detail = new Dictionary<string, object>();
            List<Dictionary<string, object>> lessons = null;
            WebView2 calendarView = null;
            try
            {
                token.ThrowIfCancellationRequested();
                if (calendar) calendarView = idleCalendars.Count > 0 ? idleCalendars.Pop() : CreateBackground();
                var web = calendar ? await InitializeBackground(calendarView) : await Background();
                int retries = calendar ? 12 : 5;
                int waitForCatalog = calendar ? 220 : 550;
                for (int step = 0; step < 2; step++)
                {
                    await Navigate(web, url.AbsoluteUri, token: token, domReady: calendar);
                    for (int retry = 0; retry < retries; retry++)
                    {
                        result = await ReadPage(web, "catalog", token: token) as Dictionary<string, object>;
                        ReadDetails(detail, result);
                        if (Rows(result, "lessons").Count > 0 || (result != null &&
                            (Flag(result, "empty") || !string.IsNullOrEmpty(Desktop.Field(result, "next"))))) break;
                        await Task.Delay(waitForCatalog, token);
                    }
                    Uri next;
                    if (Rows(result, "lessons").Count > 0 || result == null ||
                        !Desktop.IsOfficial(Desktop.Field(result, "next"), out next) || url == next) break;
                    url = next;
                }
                if (calendar && Flag(result, "more"))
                {
                    var preview = Rows(result, "lessons");
                    if (preview.Count > 0) owner.Send(new { type = "catalog-preview", course, rows = preview });
                }
                int waitForPage = calendar ? 210 : 420;
                for (int attempt = 0; attempt < 12 && result != null && Flag(result, "more"); attempt++)
                {
                    if (!Equals(await ReadPage(web, "next-catalog", token: token), true)) break;
                    int before = Rows(result, "lessons").Count;
                    bool advanced = false;
                    for (int retry = 0; retry < (calendar ? 10 : 5); retry++)
                    {
                        await Task.Delay(waitForPage, token);
                        var candidate = await ReadPage(web, "catalog", token: token) as Dictionary<string, object>;
                        ReadDetails(detail, candidate);
                        if (candidate != null && Rows(candidate, "lessons").Count > before)
                        {
                            result = candidate;
                            advanced = true;
                            break;
                        }
                        if (retry == (calendar ? 3 : 1)) await ReadPage(web, "next-catalog", token: token);
                    }
                    if (!advanced) break;
                }
                lessons = Rows(result, "lessons");
                owner.Send(new { type = "catalog", course = course, rows = lessons, detail,
                    partial = result != null && Flag(result, "more"), empty = result != null && Flag(result, "empty") });
            }
            catch (OperationCanceledException) { }
            catch (Exception) { owner.Send(new { type = "catalog", course = course, rows = Rows(result, "lessons"), detail, failed = true }); }
            finally
            {
                if (calendarView != null && !calendarView.IsDisposed)
                {
                    if (token.IsCancellationRequested || calendarView.CoreWebView2 == null) calendarView.Dispose();
                    else idleCalendars.Push(calendarView);
                }
                gate.Release();
            }
            if (!calendar && lessons != null) await CheckRecentReplays(course, lessons, token);
        }

        private async Task CheckRecentReplays(string course, List<Dictionary<string, object>> lessons, CancellationToken token)
        {
            foreach (var row in lessons.Where(item => Desktop.Field(item, "state") == "ended").Reverse().Take(4))
            {
                Uri uri;
                if (!Desktop.IsOfficial(Desktop.Field(row, "url"), out uri) || !IsLiveRoom(uri)) continue;
                if (owner.IsDisposed || token.IsCancellationRequested || !await requests.WaitAsync(0)) return;
                try
                {
                    var web = await Background();
                    await Navigate(web, uri.AbsoluteUri, 4500, token);
                    for (int attempt = 0; attempt < 4; attempt++)
                    {
                        var replay = await ReadPage(web, "check-replay", token: token) as Dictionary<string, object>;
                        if (replay != null && Flag(replay, "available"))
                        {
                            owner.Send(new { type = "replay-found", course, url = Desktop.Field(row, "url") });
                            break;
                        }
                        if (attempt < 3) await Task.Delay(350, token);
                    }
                }
                catch (Exception) { /* A replay can still be checked when the learner opens the lesson. */ }
                finally { requests.Release(); }
            }
        }
    }

    internal sealed class LoginWindow : Form
    {
        private readonly ZhihuSession session;
        private readonly string[] entries;
        private readonly WebView2 form = new WebView2 { Dock = DockStyle.Fill };
        private readonly Label notice = new Label { Dock = DockStyle.Bottom, Height = 27, ForeColor = Color.FromArgb(70, 87, 115), Padding = new Padding(12, 4, 0, 0) };
        private readonly Label status = new Label { Dock = DockStyle.Fill, BackColor = Color.White,
            ForeColor = Color.FromArgb(70, 87, 115), TextAlign = ContentAlignment.MiddleCenter, Padding = new Padding(16) };
        private const string StandardNotice = "登录由知乎处理，会话保存在这台电脑。";
        private int entry, generation;
        private ulong navigation;
        private bool initializing, retried, revealed, documentLoaded;
        internal bool Completed { get; private set; }

        internal LoginWindow(ZhihuSession session, params string[] entries)
        {
            this.session = session;
            this.entries = entries;
            Text = "登录知乎 · " + Desktop.AppName;
            StartPosition = FormStartPosition.CenterParent;
            ClientSize = new Size(580, 670);
            MinimumSize = new Size(470, 565);
            MaximizeBox = false;
            MinimizeBox = false;
            ShowInTaskbar = false;
            BackColor = Color.White;
            Font = new Font("Microsoft YaHei UI", 9);
            var footer = new FlowLayoutPanel { Dock = DockStyle.Bottom, Height = 47, Padding = new Padding(8, 4, 0, 0), BackColor = Color.FromArgb(244, 248, 253) };
            var done = new Button { Text = "我已完成登录", Height = 33, Width = 120 };
            done.Click += delegate { Finish(); };
            var refresh = new Button { Text = "重新加载", Height = 33, Width = 88 };
            refresh.Click += async delegate { await OpenEntry(entry, false); };
            var alternate = new Button { Text = "切换登录入口", Height = 33, Width = 118 };
            alternate.Click += async delegate { await OpenEntry(1 - entry, false); };
            footer.Controls.Add(done);
            footer.Controls.Add(refresh);
            footer.Controls.Add(alternate);
            notice.Text = StandardNotice;
            Controls.Add(form);
            Controls.Add(status);
            status.BringToFront();
            Controls.Add(notice);
            Controls.Add(footer);
            notice.BringToFront();
            footer.BringToFront();
        }

        private void Finish()
        {
            if (IsDisposed || Completed) return;
            Completed = true;
            Close();
        }

        private static bool CanShow(Uri uri)
        {
            return uri.Host == "www.zhihu.com" && (
                uri.AbsolutePath.StartsWith("/signin", StringComparison.Ordinal) ||
                uri.AbsolutePath == "/education/signin" ||
                uri.AbsolutePath == "/education/signin/" ||
                uri.AbsolutePath.StartsWith("/account/", StringComparison.Ordinal) ||
                uri.AbsolutePath.StartsWith("/oauth/", StringComparison.Ordinal) ||
                uri.AbsolutePath.StartsWith("/captcha", StringComparison.Ordinal));
        }

        protected override async void OnShown(EventArgs e)
        {
            base.OnShown(e);
            await OpenEntry(0, true);
        }

        private void ShowStatus(string message)
        {
            revealed = false;
            status.Text = message;
            status.Visible = true;
        }

        private async Task OpenEntry(int index, bool tryAlternate)
        {
            if (IsDisposed || initializing) return;
            entry = index;
            retried = !tryAlternate;
            int attempt = ++generation;
            navigation = 0;
            ShowStatus(index == 0 ? "正在加载知乎登录页…" : "正在加载知学堂登录页…");
            notice.Text = StandardNotice;
            try
            {
                if (form.CoreWebView2 == null)
                {
                    initializing = true;
                    try
                    {
                        var environment = await session.Environment();
                        if (IsDisposed) return;
                        await form.EnsureCoreWebView2Async(environment);
                        if (IsDisposed) return;
                        ConfigureWebView();
                    }
                    finally { initializing = false; }
                }
                form.CoreWebView2.Navigate(entries[index]);
                await Task.Delay(1200);
                if (!IsDisposed && generation == attempt && navigation == 0) Fail(attempt);
            }
            catch (Exception)
            {
                if (!IsDisposed && generation == attempt)
                {
                    ++generation;
                    ShowStatus("无法启动知乎登录，请点「重新加载」重试。");
                }
            }
        }

        private void ConfigureWebView()
        {
            var web = form.CoreWebView2;
            Desktop.RestrictSettings(web, false);
            web.NavigationStarting += delegate(object sender, CoreWebView2NavigationStartingEventArgs args)
            {
                Uri uri;
                if (Desktop.IsOfficial(args.Uri, out uri) && CanShow(uri))
                {
                    if (navigation != args.NavigationId)
                    {
                        navigation = args.NavigationId;
                        documentLoaded = false;
                        WatchPage(web, ++generation);
                    }
                    return;
                }
                args.Cancel = true;
                if (uri != null && uri.Host == "www.zhihu.com" && uri.AbsolutePath == ZhihuSession.CenterPath)
                    BeginInvoke(new Action(Finish));
                else if (!revealed) Fail(generation);
                else notice.Text = "请在当前窗口继续完成知乎登录。";
            };
            web.NewWindowRequested += delegate(object sender, CoreWebView2NewWindowRequestedEventArgs args)
            {
                args.Handled = true;
                Uri uri;
                if (args.IsUserInitiated && Desktop.IsOfficial(args.Uri, out uri) && CanShow(uri)) web.Navigate(uri.AbsoluteUri);
            };
            web.DOMContentLoaded += delegate(object sender, CoreWebView2DOMContentLoadedEventArgs args)
            {
                if (navigation == args.NavigationId) documentLoaded = true;
            };
            web.NavigationCompleted += delegate(object sender, CoreWebView2NavigationCompletedEventArgs args)
            {
                if (navigation == args.NavigationId && (args.HttpStatusCode >= 500 ||
                    (args.HttpStatusCode <= 0 && !args.IsSuccess && args.WebErrorStatus != CoreWebView2WebErrorStatus.OperationCanceled)))
                    Fail(generation);
            };
        }

        private async void WatchPage(CoreWebView2 web, int attempt)
        {
            ShowStatus("正在加载知乎登录页…");
            var deadline = DateTime.UtcNow.AddSeconds(12);
            DateTime? blankSince = null;
            const string ready = @"(() => { const body = document.body;
                if (!body || document.readyState === 'loading') return 'pending';
                const visible = node => node.getClientRects().length && getComputedStyle(node).visibility === 'visible';
                if ([...body.querySelectorAll('input:not([type=hidden]), iframe')].some(visible) ||
                    [...body.querySelectorAll('button')].some(node => visible(node) && /登录|验证|扫码/.test(node.textContent)) ||
                    [...body.querySelectorAll('img')].some(node => visible(node) && node.complete && node.naturalWidth > 0 &&
                        /二维码|扫码|qr[-_ ]?code|captcha/i.test([node.alt, node.className, node.src].join(' '))) ||
                    (location.pathname.startsWith('/account/') && body.innerText.trim().length > 0)) return 'ready';
                return document.readyState === 'complete' && !body.innerText.trim() &&
                    ![...body.querySelectorAll('img,canvas,svg')].some(visible) ? 'blank' : 'pending'; })()";
            while (!IsDisposed && attempt == generation && DateTime.UtcNow < deadline)
            {
                await Task.Delay(200);
                if (IsDisposed || attempt != generation) return;
                if (!documentLoaded) continue;
                try
                {
                    Uri uri;
                    if (!Desktop.IsOfficial(web.Source, out uri) || !CanShow(uri)) continue;
                    var probe = web.ExecuteScriptAsync(ready);
                    if (await Task.WhenAny(probe, Task.Delay(800)) != probe) continue;
                    string state = await probe;
                    if (IsDisposed || attempt != generation) return;
                    if (state == "\"ready\"")
                    {
                        revealed = true;
                        status.Visible = false;
                        return;
                    }
                    if (state == "\"blank\"")
                    {
                        var now = DateTime.UtcNow;
                        if (!blankSince.HasValue) blankSince = now;
                        else if (now - blankSince.Value >= TimeSpan.FromSeconds(2)) break;
                    }
                    else blankSince = null;
                }
                catch (InvalidOperationException) { /* Navigation can replace the document during the probe. */ }
                catch (System.Runtime.InteropServices.COMException) { }
            }
            Fail(attempt);
        }

        private void Fail(int attempt)
        {
            if (IsDisposed || generation != attempt) return;
            int recovery = ++generation;
            if (!retried)
            {
                BeginInvoke(new Action(async delegate { if (!IsDisposed && recovery == generation) await OpenEntry(1 - entry, false); }));
                return;
            }
            ShowStatus("登录页面暂时未能加载。\n请点「重新加载」，或切换登录入口。");
        }
    }
}
