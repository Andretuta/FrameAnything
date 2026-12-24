// Gera os tamanhos do ícone a partir das duas formas de interface/src/estilo/marca.svg.
// Ferramenta exclusiva da compilação. Não é instalada na máquina do usuário.
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;

internal static class Icone
{
    static byte[] Desenho(int lado)
    {
        using (var quadro = new Bitmap(lado, lado, PixelFormat.Format32bppArgb))
        using (var tinta = new SolidBrush(Color.FromArgb(255,150,62)))
        using (var g = Graphics.FromImage(quadro))
        using (var forma = new GraphicsPath())
        using (var png = new MemoryStream())
        {
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.ScaleTransform(lado/36f, lado/36f);
            g.TranslateTransform(0, 1);
            forma.AddLine(1.75f,27.4f,14.4f,4.7f);
            forma.AddBezier(14.4f,4.7f,15.92f,1.8f,20.08f,1.8f,21.6f,4.7f);
            forma.AddLine(21.6f,4.7f,24.7f,10.3f);
            forma.AddLine(24.7f,10.3f,13.1f,30f);
            forma.AddLine(13.1f,30f,3.3f,30f);
            forma.AddBezier(3.3f,30f,1.97f,30f,1.11f,28.55f,1.75f,27.4f);
            forma.CloseFigure();
            forma.AddLine(26.8f,14,34.3f,27.4f);
            forma.AddBezier(34.3f,27.4f,34.94f,28.55f,34.1f,30,32.75f,30);
            forma.AddLine(32.75f,30,17.4f,30);
            forma.CloseFigure();
            g.FillPath(tinta,forma);
            quadro.Save(png, ImageFormat.Png);
            return png.ToArray();
        }
    }

    public static void Main(string[] args)
    {
        int[] tamanhos = {16, 20, 24, 32, 40, 48, 64, 128, 256};
        var imagens = Array.ConvertAll(tamanhos, Desenho);
        using (var bin = new BinaryWriter(File.Open(args[0], FileMode.CreateNew)))
        {
            bin.Write((ushort)0);
            bin.Write((ushort)1);
            bin.Write((ushort)tamanhos.Length);
            int posicao = 6 + 16*tamanhos.Length;
            for (int i=0; i<tamanhos.Length; i++) {
                bin.Write((byte)(tamanhos[i]%256));
                bin.Write((byte)(tamanhos[i]%256));
                bin.Write((ushort)0);
                bin.Write((ushort)1);
                bin.Write((ushort)32);
                bin.Write(imagens[i].Length);
                bin.Write(posicao);
                posicao += imagens[i].Length;
            }
            foreach (var imagem in imagens) bin.Write(imagem);
        }
    }
}
