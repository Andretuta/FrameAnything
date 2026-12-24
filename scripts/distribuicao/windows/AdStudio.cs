// Iniciador local para Windows x64. Requer o .NET Framework incluído no Windows.
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Threading;
using System.Windows.Forms;
using System.Reflection;

[assembly: AssemblyTitle("FrameAnything")]
[assembly: AssemblyProduct("FrameAnything")]
[assembly: AssemblyDescription("Local video studio for scripting, editing and exporting video with Cinetic")]

internal sealed class AdStudio : ApplicationContext
{
    static readonly string Raiz = AppDomain.CurrentDomain.BaseDirectory;
    static readonly string App = Path.Combine(Raiz, "app");
    static readonly bool Instalado = File.Exists(Path.Combine(Raiz, "instalado.txt"));
    static readonly bool UpdateProbe = Environment.GetEnvironmentVariable("FRAMEANYTHING_UPDATE_PROBE") == "1";
    static readonly string Porta = Instalado ? "31722" : "31723";
    static readonly string Origem = "http://127.0.0.1:" + Porta;
    readonly Control chamadas = new Control();
    readonly NotifyIcon icone = new NotifyIcon();
    readonly Process servidor = new Process();
    readonly System.Windows.Forms.Timer verificar = new System.Windows.Forms.Timer();
    readonly EventWaitHandle reabrir;
    bool pronto, encerrando, saiu;

    static string L(string english, string portugues)
    {
        return System.Globalization.CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "pt" ? portugues : english;
    }

    static ProcessStartInfo Opcoes(string argumentos)
    {
        var node = Path.Combine(App, @"runtime\bin\node.exe");
        var inicio = new ProcessStartInfo(node, argumentos);
        inicio.WorkingDirectory = App;
        inicio.CreateNoWindow = true;
        inicio.UseShellExecute = false;
        foreach (string chave in new [] { "NODE_OPTIONS", "NODE_PATH", "ELECTRON_RUN_AS_NODE", "VITE_SO_NOVA",
                "NODE_EXTRA_CA_CERTS", "ESTUDIO_DADOS", "ESTUDIO_VIDEO_PROJETO", "ESTUDIO_VIDEO_ESTILOS",
                "ESTUDIO_VIDEO_TEMP", "ESTUDIO_VIDEO_EVENTOS", "ESTUDIO_VIDEO_OFERTAS", "ESTUDIO_VIDEO_CORTES",
                "ESTUDIO_VIDEO_AMOSTRAS",
                "ESTUDIO_NAVEGADOR", "FRAMEANYTHING_RELEASE_PASSWORD", "FRAMEANYTHING_UPDATE_PROBE" })
            inicio.EnvironmentVariables.Remove(chave);
        return inicio;
    }

    static void Avisar(string texto)
    {
        MessageBox.Show(texto, "FrameAnything", MessageBoxButtons.OK, MessageBoxIcon.Information);
    }

    static void Abrir(string tela)
    {
        try { Process.Start(new ProcessStartInfo(Origem + tela) { UseShellExecute = true }); }
        catch { Avisar(L("Open this address in a browser\n", "Abra este endereço no navegador:\n") + Origem); }
    }

    AdStudio(EventWaitHandle sinal)
    {
        reabrir = sinal;
        chamadas.CreateControl();
        var menu = new ContextMenuStrip();
        menu.Items.Add(L("Open FrameAnything", "Abrir FrameAnything"), null, delegate { if (pronto) Abrir("/#/"); });
        menu.Items.Add(L("Connect AI", "Conectar IA"), null, delegate { if (pronto) Abrir("/#/configuracoes"); });
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add(L("Quit", "Encerrar"), null, delegate {
            if (encerrando || saiu) return;
            try { servidor.StandardInput.WriteLine("encerrar"); encerrando = true; }
            catch (IOException) { Fechar(); }
        });
        icone.Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        icone.Text = L("FrameAnything · Starting", "FrameAnything · Iniciando");
        icone.ContextMenuStrip = menu;
        icone.DoubleClick += delegate { if (pronto) Abrir("/#/"); };
        var opcoes = Opcoes("server.js --prod --host 127.0.0.1 --port " + Porta +
            (Instalado ? " --instalado" : " --portatil") + " --bandeja");
        opcoes.RedirectStandardInput = opcoes.RedirectStandardOutput = true;
        servidor.StartInfo = opcoes;
        servidor.OutputDataReceived += delegate(object o, DataReceivedEventArgs e) {
            if (e.Data == null || chamadas.IsDisposed) return;
            try { chamadas.BeginInvoke((Action)delegate {
                if (e.Data == "OCUPADO") {
                    encerrando = false;
                    Avisar(L("A chat, export or update is running. Wait for it to finish.", "Há uma conversa, gravação ou atualização em andamento. Aguarde a conclusão."));
                }
                if (pronto || (e.Data != "PRONTO RETOMAR" && e.Data != "PRONTO /#/" && e.Data != "PRONTO /#/configuracoes")) return;
                pronto = true;
                icone.Text = Instalado ? "FrameAnything" : L("FrameAnything portable", "FrameAnything portátil");
                if (e.Data != "PRONTO RETOMAR") Abrir(e.Data.Substring(7));
            }); } catch (InvalidOperationException) { /* Processo já encerrado. */ }
        };
        servidor.Start();
        servidor.BeginOutputReadLine();
        icone.Visible = true;
        verificar.Interval = 450;
        verificar.Tick += delegate {
            if (servidor.HasExited) {
                // A message box runs a nested event loop. Stop the timer before it can reenter.
                verificar.Stop();
                // On an update probe the parent can roll back as soon as we exit.
                // Keep reporting normal launch errors and crashes after startup.
                if (pronto ? servidor.ExitCode != 0 : !UpdateProbe)
                    Avisar(L("The studio stopped. Check the extracted folder, free space and whether port ", "O estúdio não iniciou ou foi interrompido. Confira se extraiu a pasta inteira, se há espaço e se a porta ") + Porta + L(" is available.", " está livre."));
                Fechar();
            } else if (pronto && reabrir.WaitOne(0)) Abrir("/#/");
        };
        verificar.Start();
    }

    void Fechar()
    {
        if (saiu) return;
        saiu = true;
        verificar.Stop();
        icone.Visible = false;
        icone.Dispose();
        servidor.Dispose();
        chamadas.Dispose();
        ExitThread();
    }

    [STAThread]
    static int Main(string[] args)
    {
        bool testar = args.Length == 1 && args[0] == "--validar";
        try {
            if (testar) {
                using (var teste = Process.Start(Opcoes("verificar.mjs ."))) {
                    teste.WaitForExit();
                    return teste.ExitCode;
                }
            }
            bool primeira;
            using (var sinal = new EventWaitHandle(false, EventResetMode.AutoReset,
                    @"Local\AdStudio-Abrir-" + Porta, out primeira)) {
                if (!primeira) { sinal.Set(); return 0; }
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                Application.Run(new AdStudio(sinal));
            }
            return 0;
        } catch {
            if (!testar && !UpdateProbe) Avisar(L("Extract the full FrameAnything archive to a writable folder.", "Confira se extraiu o FrameAnything inteiro em uma pasta com permissão de escrita."));
            return 1;
        }
    }
}
