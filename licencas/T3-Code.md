# Provedores do T3 Code

O AdStudio usou o [T3 Code](https://github.com/pingdotgg/t3code) como referência para os fluxos de autenticação e seleção de modelos e adaptou ícones dos provedores e o mapeamento de planos em 15/12/2026. As telas seguem a [identidade do AdStudio](../interface/DESIGN.md). O código é distribuído sob a licença MIT, que permite o uso comercial com a preservação do aviso abaixo. As marcas pertencem aos respectivos titulares.

- [Ícones](https://github.com/pingdotgg/t3code/blob/main/apps/web/src/components/Icons.tsx) e [marcas dos provedores](https://github.com/pingdotgg/t3code/tree/main/packages) em provider-cursor, provider-muse, provider-opencode e provider-pi.
- [Configurações](https://github.com/pingdotgg/t3code/tree/main/apps/web/src/components/settings) e [seletor no chat](https://github.com/pingdotgg/t3code/tree/main/apps/web/src/components/chat).
- [Provedores no servidor](https://github.com/pingdotgg/t3code/tree/main/apps/server/src/provider).

MIT License

Copyright (c) 2026 T3 Tools Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Integrações opcionais

O pacote [@cursor/sdk 1.5.5](https://www.npmjs.com/package/@cursor/sdk/v/1.5.5), seus módulos nativos e a dependência de telemetria declarada pelo distribuidor são dependências opcionais para Grok Build. O pacote da Anysphere tem licença própria e o uso comercial depende dos [termos da Cursor](https://cursor.com/terms-of-service). Não integra o código MIT do T3. O AdStudio usa a autenticação do SDK em um perfil local separado após solicitação do usuário.

As dependências [@statsig/js-client](https://www.npmjs.com/package/@statsig/js-client/v/3.31.0) e [@statsig/client-core](https://www.npmjs.com/package/@statsig/client-core/v/3.31.0), ambas na versão 3.31.0, têm licença ISC, que permite uso comercial.

ISC License (ISC)
Copyright (c) 2021, Statsig, Inc.

Permission to use, copy, modify, and/or distribute this software for any purpose
with or without fee is hereby granted, provided that the above copyright notice
and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS
OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER
TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
THIS SOFTWARE.

O pacote [@muse-code/sdk 1.4.6](https://www.npmjs.com/package/@muse-code/sdk/v/1.4.6) usa a licença MIT, que permite uso comercial. O programa Muse Code é instalado e licenciado separadamente.

MIT License

Copyright (c) Meta Platforms, Inc. and affiliates.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
