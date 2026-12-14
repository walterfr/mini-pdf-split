# Mini PDF Split 📚✂️

Ferramenta web rápida e privada para dividir páginas duplas de PDFs digitalizados (como livros escaneados abertos) em páginas individuais sequenciais.

🔗 **Demo ao vivo:** [https://walterfr.github.io/mini-pdf-split/](https://walterfr.github.io/mini-pdf-split/)

## ✨ Funcionalidades

- **Corte sem perda de qualidade**: Divisão **vertical** (estilo livro) e **horizontal** (paisagem) via `CropBox` + `MediaBox`, preservando resolução original e texto selecionável.
- **Pré-visualização interativa**: Renderização das páginas com linha de corte ajustável (**40% a 60%**) e indicador da ordem das páginas resultantes.
- **Rotação antes do corte**: Suporte a **0°**, **90° horário**, **90° anti-horário** e **180°**, respeitando a rotação pré-existente do PDF.
- **Detecção e exceções de páginas**: Opções para pular a primeira página (**Capa**), pular a última página (**Contracapa**) e **autodetectar páginas simples** (retrato).
- **Ordem de leitura**: Suporte a leitura padrão (Esquerda → Direita) e **Direita → Esquerda (Mangá/RTL)**.
- **Privacidade total**: Processamento **100% local no navegador** (`pdf-lib` + `pdfjs-dist`); nenhum arquivo é enviado a servidores.

## 🚀 Como Executar

1. **Instale as dependências**:
   ```bash
   npm install
   ```

2. **Inicie o servidor de desenvolvimento**:
   ```bash
   npm run dev
   ```

3. **Gere o build de produção**:
   ```bash
   npm run build
   ```

4. **Publique no GitHub Pages**:
   ```bash
   npm run deploy
   ```

## 🛠️ Tecnologias

- [Vite](https://vitejs.dev/) - Bundler e servidor de desenvolvimento.
- [pdf-lib](https://pdf-lib.js.org/) - Manipulação de PDF no navegador.
- [PDF.js (`pdfjs-dist`)](https://mozilla.github.io/pdf.js/) - Renderização de pré-visualização das páginas.
- [Lucide Icons](https://lucide.dev/) - Ícones da interface.
- Vanilla CSS - Estilização leve sem frameworks pesados.

---

Feito com ♥ em Fortaleza.

## Apoie o projeto

Se este projeto te ajudou, considere apoiar o desenvolvimento — qualquer contribuição ajuda a manter e melhorar o projeto:

- ❤️ [GitHub Sponsors](https://github.com/sponsors/walterfr)
- ☕ [Ko-fi](https://ko-fi.com/walterfr)
- ☕ [Buy Me a Coffee](https://buymeacoffee.com/walterfr)

### Pix (Brasil)

Escaneie o QR code no app do seu banco, ou use a chave **copia e cola** abaixo:

<img src="https://raw.githubusercontent.com/walterfr/UltraStarKaraokeMaker/main/docs/pix-qr.png" alt="QR Code Pix" width="200" />

```
00020101021126400014br.gov.bcb.pix0118walterfr@gmail.com5204000053039865802BR5915WALTER REBOUCAS6009FORTALEZA62070503***63045603
```
