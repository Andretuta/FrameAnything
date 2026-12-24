"""O catálogo legado não pode substituir a navegação do estúdio."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest


class RotasDoEstudio(unittest.TestCase):
    def test_gerador_preserva_os_dois_modulos_de_rotas(self):
        raiz = Path(__file__).resolve().parents[1]
        with TemporaryDirectory() as d:
            pasta = Path(d)
            ferramenta = pasta / "ferramentas" / "juntar_telas.py"
            ferramenta.parent.mkdir()
            shutil.copyfile(raiz / "ferramentas" / ferramenta.name, ferramenta)
            interface = pasta / "interface"
            partes = interface / "telas_partes"
            partes.mkdir(parents=True)
            telas = interface / "src" / "telas"
            telas.mkdir(parents=True)
            (telas.parent / "main.jsx").write_text("", encoding="utf8")
            (telas / "Teste.jsx").write_text("export default () => null", encoding="utf8")
            parte = {"tela": "teste", "rotas": {"/antiga": "src/telas/Teste.jsx"}}
            (partes / "teste.json").write_text(json.dumps(parte), encoding="utf8")
            modulos = {n: (raiz / "interface" / "src" / "telas" / n).read_bytes()
                       for n in ("rotas.js", "indice.js")}
            for nome, original in modulos.items():
                (telas / nome).write_bytes(original)

            for args in ([], ["--exportar-legado"]):
                subprocess.run([sys.executable, str(ferramenta), *args], cwd=pasta, check=True, capture_output=True)
                self.assertIn("teste", json.loads((interface / "telas.json").read_text(encoding="utf8"))["telas"])
                for nome, original in modulos.items():
                    self.assertEqual((telas / nome).read_bytes(), original, nome)
            for nome in modulos:
                copia = pasta / "dados" / "telas-legadas" / nome
                self.assertIn("/antiga", copia.read_text(encoding="utf8"))


if __name__ == "__main__":
    unittest.main()
