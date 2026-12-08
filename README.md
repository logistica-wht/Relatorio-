# Wheaton Logística – Relatório de Exportação

Preenche o **Informe de Contenedor** a partir dos documentos de uma pasta, com fotos escolhidas manualmente, e salva em **PDF**, **PowerPoint** ou **LibreOffice**.
Os documentos são processados no próprio aparelho; o aplicativo não os envia a nenhum servidor.

> ⚠️ **Antes de publicar:** este projeto contém o logotipo e o modelo de relatório da empresa. Confirme que você tem autorização.
> Nunca envie documentos reais de embarque (notas, facturas, ordens de coleta) para o repositório.

## 1. Colocar no GitHub
1. Entre em github.com, clique em **New repository**, dê o nome `wheaton-logistica` e crie.
2. Extraia o ZIP no computador.
3. No repositório: **Add file > Upload files** e arraste **o conteúdo** da pasta `wheaton-logistica` (o `index.html` deve ficar na raiz). Clique em **Commit changes**.
4. Confira se apareceu a pasta `.github`. Se não apareceu: **Add file > Create new file**, digite o nome
   `.github/workflows/instalador-windows.yml`, cole o conteúdo do arquivo de mesmo nome e salve.

## 2. Publicar o site (aplicativo instalável pelo navegador)
1. **Settings > Pages**.
2. Em **Source**, escolha **Deploy from a branch**; branch **main**, pasta **/(root)**; **Save**.
3. Aguarde alguns minutos. O endereço será `https://SEU-USUARIO.github.io/wheaton-logistica/`.

No plano gratuito do GitHub, o Pages exige repositório **público**. O site publicado fica acessível a quem tiver o endereço.

### Instalar
| Aparelho | Como |
|---|---|
| Windows (Chrome/Edge) | Abra o endereço e clique em **Instalar aplicativo** (ou no ícone de instalar na barra de endereço) |
| Android (Chrome) | Abra o endereço > menu **⋮** > **Instalar app** / **Adicionar à tela inicial** |
| iPhone/iPad (Safari) | Abra o endereço > **Compartilhar** > **Adicionar à Tela de Início** |

Depois da primeira abertura completa, funciona sem internet.
**Se não instalar:** abra o painel **"📲 Instalar como aplicativo / diagnóstico"** no topo da página. Ele mostra, com ✔ e ✘, o que está impedindo (arquivo aberto sem endereço https, navegador dentro do WhatsApp, ícone faltando, etc.).
No Android use o **Google Chrome**, aberto diretamente pelo endereço do site.
No celular o navegador não permite escolher uma pasta inteira: o botão vira **Escolher arquivos do embarque**; marque todos os documentos.

## 3. Gerar o instalador `.exe` para Windows (opcional)
1. Aba **Actions** > **Gerar instalador Windows** > **Run workflow**.
2. Quando terminar (ícone verde), abra a execução e baixe **Wheaton-Logistica-Windows** em *Artifacts*.
3. Dentro há o **instalador** e a versão **portátil** (não precisa instalar).

Para publicar na página **Releases**, crie uma versão com a etiqueta `v1.0.0` (**Releases > Draft a new release > Choose a tag**).
Se a versão já tiver sido criada pela tela, o último passo do workflow pode falhar; os arquivos continuam em *Artifacts*.

O instalador não é assinado digitalmente: o Windows pode mostrar o aviso do SmartScreen (**Mais informações > Executar assim mesmo**). Siga a política de TI da empresa.

Para gerar no seu computador (com Node.js instalado): `npm install` e `npm run dist`.

## Como usar
1. **Escolher pasta** do embarque (Check List, Factura, DANFE/XML, Ordem de Coleta).
2. Conferir os campos. `Informe de Contenedor Nº` e `Tipo` são manuais; `Despacho` fica em branco; `Fecha` é a data da carga.
3. **Adicionar fotos**.
4. **Salvar em PDF** (ou PowerPoint / LibreOffice).

DANFE em PDF com várias notas: cada nota é lida separadamente (Factura Fiscal, Quantidade, Número, Peso Bruto, Valor total da nota, Código do produto e Quant.). O que a nota não tiver fica em branco.

PDF escaneado ou foto de documento não é lido. Modelos opcionais de preenchimento estão em `modelos-de-dados/` (o nome do arquivo deve começar com `dados`).

## Estrutura
| Caminho | Conteúdo |
|---|---|
| `index.html`, `sw.js`, `manifest.webmanifest`, `icons/` | aplicativo web instalável |
| `electron/`, `build/`, `package.json` | aplicativo Windows |
| `.github/workflows/` | geração automática do `.exe` |
| `codigo-fonte/` | código; depois de alterar, rode `python codigo-fonte/montar.py` |
| `modelos/` | modelos do relatório |

Bibliotecas incluídas: JSZip, PDF.js e pdf-lib (licenças em `codigo-fonte/bibliotecas/`).
