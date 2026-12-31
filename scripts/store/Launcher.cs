// FILE: scripts/store/Launcher.cs
// PURPOSE: Lazycow.exe of the Microsoft Store package: what the Start menu opens. It shows a small window while the studio starts,
//          then opens the studio's page in the person's own browser. No PowerShell and no command window.
// OVERVIEW: Runs node\node.exe app\scripts\store\start.mjs out of sight and reads its last line: "OPEN <address>", else why not.
//          Built a second time as LazycowAtSignIn.exe, which Windows starts at sign-in when the person has switched that on
//          (Settings, Apps, Startup): that one shows nothing and opens nothing.
// USAGE: compiled by scripts/store/build.mjs with the C# compiler every Windows has (.NET Framework 4: C# 5 only).
using System;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Windows.Forms;

[assembly: AssemblyTitle("Lazycow Studio")]
[assembly: AssemblyProduct("Lazycow Studio")]

static class Launcher
{
    static bool ja = CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "ja";
    static string last = "";

    [STAThread]
    static void Main()
    {
        string me = Assembly.GetExecutingAssembly().Location, here = Path.GetDirectoryName(me);
        bool quiet = Path.GetFileNameWithoutExtension(me).EndsWith("AtSignIn", StringComparison.OrdinalIgnoreCase);
        bool first;
        using (var one = new Mutex(true, "Local\\LazycowStudioStart", out first))
        {
            if (!first) return;  // it is already starting: that one opens the page
            Application.EnableVisualStyles();
            Form form = quiet ? null : Window(me);
            var work = new Thread(delegate()
            {
                try { Run(here); } catch (Exception e) { last = e.Message; }
                if (form != null) form.BeginInvoke(new Action(form.Close));
            });
            if (form != null) { form.Shown += delegate { work.Start(); }; Application.Run(form); }
            else { work.Start(); work.Join(); }
            if (quiet) return;
            if (last.StartsWith("OPEN http://127.0.0.1:")) { Process.Start(new ProcessStartInfo(last.Substring(5)) { UseShellExecute = true }); return; }
            MessageBox.Show((ja ? "スタジオを起動できませんでした。パソコンを再起動して、もう一度開いてください。\n\nくわしい記録:\n" : "The studio did not start. Restart the computer and open it again.\n\nThe details are here:\n") + last,
                "Lazycow Studio", MessageBoxButtons.OK, MessageBoxIcon.Warning);
        }
    }

    static void Run(string here)
    {
        var info = new ProcessStartInfo(Path.Combine(here, "node\\node.exe"), "\"" + Path.Combine(here, "app\\scripts\\store\\start.mjs") + "\"")
        {
            UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, StandardOutputEncoding = Encoding.UTF8, WorkingDirectory = Path.Combine(here, "app")
        };
        using (var p = Process.Start(info))
        {
            string line;
            while (!last.StartsWith("OPEN ") && (line = p.StandardOutput.ReadLine()) != null) if (line.Trim() != "") last = line.Trim();
        }
    }

    static Form Window(string me)
    {
        var form = new Form { Text = "Lazycow Studio", FormBorderStyle = FormBorderStyle.FixedDialog, StartPosition = FormStartPosition.CenterScreen, ClientSize = new Size(380, 112),
            MaximizeBox = false, MinimizeBox = false, ControlBox = false, BackColor = Color.White, Font = new Font(ja ? "Yu Gothic UI" : "Segoe UI", 10F), Icon = Icon.ExtractAssociatedIcon(me) };
        form.Controls.Add(new PictureBox { Image = form.Icon.ToBitmap(), SizeMode = PictureBoxSizeMode.Zoom, Bounds = new Rectangle(24, 28, 56, 56) });
        form.Controls.Add(new Label { Text = ja ? "スタジオを起動しています。\nブラウザーが開きます。" : "The studio is starting.\nYour browser opens in a moment.", Bounds = new Rectangle(98, 34, 270, 50) });
        return form;
    }
}
