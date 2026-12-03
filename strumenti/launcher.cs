// Il Ricettario del Mondo - avvio - Autore: Davide Miocic (compilato da "CREA Ricettario.exe.bat" con il compilatore .NET gia presente in Windows)
using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;
using System.Reflection;

[assembly: AssemblyTitle("Il Ricettario del Mondo")]
[assembly: AssemblyDescription("Ricette, alimenti, conservazione e sicurezza alimentare")]
[assembly: AssemblyCompany("Davide Miocic")]
[assembly: AssemblyProduct("Il Ricettario del Mondo")]
[assembly: AssemblyCopyright("Copyright (c) 2026 Davide Miocic")]
[assembly: AssemblyVersion("1.9.0.0")]
[assembly: AssemblyFileVersion("1.9.0.0")]

static class Program
{
    [STAThread]
    static void Main()
    {
        string dir = AppDomain.CurrentDomain.BaseDirectory;
        string page = Path.Combine(Path.Combine(dir, "app"), "index.html");
        if (!File.Exists(page))
        {
            MessageBox.Show("Non trovo app\\index.html.\nTieni Ricettario.exe nella cartella del programma.",
                "Il Ricettario del Mondo", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return;
        }
        string url = new Uri(page).AbsoluteUri;
        string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        string pf = Environment.GetEnvironmentVariable("ProgramW6432") ?? Environment.GetEnvironmentVariable("ProgramFiles") ?? "";
        string pf86 = Environment.GetEnvironmentVariable("ProgramFiles(x86)") ?? "";
        string[] cands = {
            pf86 + @"\Microsoft\Edge\Application\msedge.exe",
            pf + @"\Microsoft\Edge\Application\msedge.exe",
            local + @"\Microsoft\Edge\Application\msedge.exe",
            pf + @"\Google\Chrome\Application\chrome.exe",
            pf86 + @"\Google\Chrome\Application\chrome.exe",
            local + @"\Google\Chrome\Application\chrome.exe"
        };
        string prof = Path.Combine(local, "RicettarioDelMondo");
        foreach (string c in cands)
        {
            if (File.Exists(c))
            {
                ProcessStartInfo psi = new ProcessStartInfo(c,
                    "--app=\"" + url + "\" --user-data-dir=\"" + prof + "\" --no-first-run --no-default-browser-check --window-size=1400,900");
                psi.UseShellExecute = false;
                Process.Start(psi);
                return;
            }
        }
        Process.Start(url);
    }
}
