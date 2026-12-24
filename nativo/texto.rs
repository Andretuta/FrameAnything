//! Núcleo opcional da preparação do PP-OCR. Sem pacotes, alocações, estado
//! global, chamadas de sistema ou paralelismo. A inferência continua na GPU.
#![no_std]

#[cfg(target_env = "msvc")]
#[no_mangle]
pub static _fltused: i32 = 0;

// Mesmas constantes f32 da implementação NumPy. Não usar operações fundidas.
const MEDIA: [f32; 3] = [0.485 * 255., 0.456 * 255., 0.406 * 255.];
const FATOR: [f32; 3] = [1. / (0.229 * 255.), 1. / (0.224 * 255.), 1. / (0.225 * 255.)];

/// RGB compacto, intercalado, para três planos BGR normalizados.
/// # Safety
/// Os blocos são independentes e válidos pelos comprimentos fornecidos.
/// O destino é alinhado como f32, com o espaço de preenchimento já zerado.
#[no_mangle]
pub unsafe extern "C" fn preparar_rgb_v1(
    rgb: *const u8, bytes: usize, out: *mut f32, floats: usize,
    largura: usize, altura: usize, passo: usize, linhas: usize,
) -> i32 {
    if rgb.is_null() || out.is_null() || !out.is_aligned() ||
        largura == 0 || altura == 0 || largura > passo || altura > linhas ||
        passo > 4096 || linhas > 4096 || bytes != largura * altura * 3 ||
        floats != passo * linhas * 3 {
        return 0;
    }
    let plano = passo * linhas;
    for y in 0..altura {
        let p = unsafe { rgb.add(y * largura * 3) };
        let b = unsafe { out.add(y * passo) };
        let g = unsafe { b.add(plano) };
        let r = unsafe { g.add(plano) };
        for x in 0..largura {
            // Os limites acima garantem que x e y pertencem aos dois buffers.
            unsafe {
                *b.add(x) = (*p.add(3 * x + 2) as f32 - MEDIA[0]) * FATOR[0];
                *g.add(x) = (*p.add(3 * x + 1) as f32 - MEDIA[1]) * FATOR[1];
                *r.add(x) = (*p.add(3 * x) as f32 - MEDIA[2]) * FATOR[2];
            }
        }
    }
    1
}

// Cada trecho da linha guarda seus limites e um índice para o grupo ao
// qual pertence. A mesma estrutura guarda os grupos e as duas linhas
// consecutivas. A memória é cedida pelo chamador, sem alocação por trecho.
#[repr(C)]
#[derive(Clone, Copy)]
struct Regiao {
    l: u32,
    t: u32,
    r: u32,
    b: u32,
    pai: u32,
}

const MAX_TRECHOS: usize = 120_000;

/// Máscara booleana compacta. Retorna a quantidade de caixas em ordem de
/// descoberta, -1 para parâmetros inválidos e -2 para ruído excessivo.
/// # Safety
/// O chamador fornece dois blocos distintos e válidos pelos comprimentos
/// informados. O segundo é gravável e alinhado para u32. Somente as quatro
/// coordenadas das primeiras N linhas da saída devem ser usadas.
#[no_mangle]
pub unsafe extern "C" fn regioes_v1(
    mascara: *const u8, bytes: usize, largura: usize, altura: usize,
    memoria: *mut u32, inteiros: usize,
) -> i32 {
    if mascara.is_null() || memoria.is_null() || !memoria.is_aligned() ||
        largura == 0 || largura > 4096 || altura == 0 || altura > 4096 ||
        bytes != largura * altura {
        return -1;
    }
    // No máximo ceil(largura / 2) trechos disjuntos de pixels por linha.
    let n = (largura + 1) / 2;
    let limite = MAX_TRECHOS.min(n * altura);
    if inteiros != (limite + 2 * n) * 5 {
        return -1;
    }
    let grupos = memoria.cast::<Regiao>();
    // O pai só aponta para um grupo já criado. Fusões ligam duas raízes
    // distintas e a compressão do caminho não muda a ordem das caixas.
    unsafe {
        let mut anterior = grupos.add(limite);
        let mut atual = anterior.add(n);
        let (mut total, mut usados, mut trechos) = (0usize, 0usize, 0usize);
        for y in 0..altura {
            let linha = mascara.add(y * largura);
            let (mut x, mut primeiro, mut escritos) = (0usize, 0usize, 0usize);
            while x < largura {
                while x < largura && *linha.add(x) == 0 { x += 1; }
                if x == largura { break; }
                let l = x as u32;
                while x < largura && *linha.add(x) != 0 { x += 1; }
                let r = x as u32;
                trechos += 1;
                if trechos > limite { return -2; }
                // < e > mantêm contato na diagonal, como na referência.
                while primeiro < usados && (*anterior.add(primeiro)).r < l { primeiro += 1; }
                let mut pai = total;
                for i in primeiro..usados {
                    let trecho = *anterior.add(i);
                    if trecho.l > r { break; }
                    let mut idx = trecho.pai as usize;
                    while (*grupos.add(idx)).pai as usize != idx {
                        let proximo = (*grupos.add(idx)).pai as usize;
                        (*grupos.add(idx)).pai = (*grupos.add(proximo)).pai;
                        idx = proximo;
                    }
                    if pai == total {
                        pai = idx;
                    } else if pai != idx {
                        let origem = *grupos.add(idx);
                        (*grupos.add(idx)).pai = pai as u32;
                        let destino = &mut *grupos.add(pai);
                        destino.l = destino.l.min(origem.l);
                        destino.t = destino.t.min(origem.t);
                        destino.r = destino.r.max(origem.r);
                    }
                }
                let trecho = Regiao { l, t: y as u32, r, b: (y + 1) as u32, pai: pai as u32 };
                if pai == total {
                    grupos.add(total).write(trecho);
                    total += 1;
                } else {
                    let g = &mut *grupos.add(pai);
                    g.l = g.l.min(l);
                    g.r = g.r.max(r);
                    g.b = trecho.b;
                }
                atual.add(escritos).write(trecho);
                escritos += 1;
            }
            core::mem::swap(&mut anterior, &mut atual);
            usados = escritos;
        }
        let mut saida = 0;
        for i in 0..total {
            let g = *grupos.add(i);
            let (w, h) = (g.r - g.l, g.b - g.t);
            if g.pai as usize == i && w >= 3 && h >= 2 && w * h >= 10 {
                grupos.add(saida).write(g);
                saida += 1;
            }
        }
        saida as i32
    }
}

/// Cobre linhas sensíveis e prepara os dados do PNG RGB de 8 bits em uma passagem.
/// Nas linhas cobertas o original sequer é lido. Intervalos são [de, até).
/// # Safety
/// Os três blocos são válidos pelos comprimentos fornecidos e disjuntos.
/// O destino é gravável e faixas aponta para 2 * pares inteiros alinhados.
#[no_mangle]
pub unsafe extern "C" fn cobrir_png_v1(
    rgb: *const u8, bytes: usize, destino: *mut u8, tamanho: usize,
    largura: usize, altura: usize, faixas: *const u32, pares: usize,
) -> i32 {
    if rgb.is_null() || destino.is_null() || largura == 0 || largura > 2160 ||
        altura == 0 || altura > 2160 || bytes != 3 * largura * altura ||
        tamanho != bytes + altura || pares > altura ||
        (pares > 0 && (faixas.is_null() || !faixas.is_aligned())) {
        return 0;
    }
    // Rejeita o conjunto inteiro antes de escrever o primeiro byte.
    let mut anterior = 0;
    for i in 0..pares {
        let de = unsafe { *faixas.add(2*i) } as usize;
        let ate = unsafe { *faixas.add(2*i+1) } as usize;
        if de < anterior || de >= ate || ate > altura { return 0; }
        anterior = ate;
    }
    let passo = 3 * largura;
    let mut i = 0;
    for y in 0..altura {
        unsafe {
            let q = destino.add(y * (passo+1));
            if i < pares && y == *faixas.add(2*i+1) as usize { i += 1; }
            if i < pares && y >= *faixas.add(2*i) as usize {
                *q = 0; // PNG None
                for x in 0..largura {
                    *q.add(3*x+1) = 34;
                    *q.add(3*x+2) = 41;
                    *q.add(3*x+3) = 47;
                }
            } else {
                *q = 1; // PNG Sub: diferença para o mesmo canal do pixel à esquerda.
                let p = rgb.add(y * passo);
                *q.add(1) = *p;
                *q.add(2) = *p.add(1);
                *q.add(3) = *p.add(2);
                for j in 3..passo {
                    *q.add(j+1) = (*p.add(j)).wrapping_sub(*p.add(j-3));
                }
            }
        }
    }
    1
}
