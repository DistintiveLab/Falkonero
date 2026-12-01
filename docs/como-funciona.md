# Como funciona

## Por que QML (e não Python)?

O Falkon suporta plugins em Python desde a versão 3.1 — mas **somente quando
compilado com esse suporte**, e os pacotes do Debian/Ubuntu e do Flathub são
compilados sem ele. Um plugin Python simplesmente não aparece no diálogo de
Extensões nesses builds.

O suporte a plugins **QML**, por outro lado, é compilado incondicionalmente no
núcleo do Falkon. Por isso a versão atual do Falkonero é um plugin QML puro
(`main.qml` + JavaScript ES5), que funciona em qualquer Falkon recente sem
flags nem dependências extras. A versão 1, em Python, está preservada em
`attic/python/` no repositório apenas como referência.

Um plugin QML do Falkon é um diretório contendo `metadata.desktop` (com
`X-Falkon-Type=Extension/Qml`) e `main.qml`, cujo item raiz é
`Falkon.PluginInterface`. O botão da barra de ferramentas é um
`Falkon.BrowserAction`.

## Fluxo de salvamento

O fluxo imita o conector oficial do Zotero, falando com o servidor local
(`http://127.0.0.1:23119/connector/`) via `XMLHttpRequest` — sem CORS e com
os cabeçalhos exigidos pelo conector
(`X-Zotero-Connector-API-Version: 3`, `Zotero-Allowed-Request: true`):

1. **Extração de metadados** — o script `extract.js` é injetado na página via
   `Tab.execJavaScript` e lê tags Highwire Press (`citation_*`), Dublin Core
   (`DC.*`), OpenGraph (`og:*`) e blocos JSON-LD, além de cookies e referrer.
2. **`POST ping`** — verifica se o Zotero está rodando; se não, avisa e para.
3. **`POST detect`** — envia `{uri, html, cookie}` e recebe a lista de
   translators que se aplicam à página.
4. **Decisão de caminho** (`decideSavePath`):
   - **Com metadados embutidos aproveitáveis** (qualquer campo `citation_*`,
     item JSON-LD, ou título DC/OG): monta um item Zotero a partir dos
     metadados e envia via **`POST saveItems`** — o mesmo que o translator
     *Embedded Metadata* do conector oficial faria. O translator detectado é
     usado apenas para enriquecer a notificação;
   - **Sem metadados**: salva a página como snapshot via
     **`POST saveSnapshot`**.

!!! note
    A decisão de salvar itens **não** depende do `detect` retornar
    translators — depende apenas dos metadados extraídos. O `detect` serve
    para o rótulo do translator e para confirmar quando não há nada
    aproveitável.

## A limitação dos 500 ms e a extração em duas chamadas

O `execJavaScript` do Falkon tem um timeout interno de ~500 ms. Serializar o
`outerHTML` de uma página pesada junto com os metadados estourava esse limite,
a chamada retornava vazia e tudo degradava para snapshot. A solução foi
dividir em **duas chamadas sequenciais**:

1. **Metadados** (rápida): apenas leitura de `<meta>`/JSON-LD — bem abaixo do
   timeout;
2. **HTML** (melhor esforço): `outerHTML` truncado em ~3 MB, usado apenas pelo
   `detect`. Se essa chamada falhar, o fluxo continua sem HTML — no pior caso
   o `detect` não casa nenhum translator, mas os metadados já extraídos ainda
   geram um item completo.

Cada etapa degrada isoladamente: se a extração de metadados falhar por
completo, o plugin salva um snapshot e avisa na notificação que houve falha.

## O ícone do botão e o workaround do popup

No Falkon (25.04), `QmlBrowserActionButton::setIcon()` **descarta o ícone
silenciosamente quando o botão não tem `popup`** — a resolução do caminho do
ícone usa o contexto de criação do popup. Mas declarar um popup faz com que
toda clique abra uma janela popup.

O plugin contorna isso com um **popup transitório**: um componente vazio é
atribuído ao `popup` apenas durante a inicialização, o ícone é atribuído em
seguida (com o popup ainda presente, então o caminho resolve), e o popup é
anulado logo depois — nenhuma janela popup é exibida ao clicar.

## O aviso "No popup to show"

Ao clicar no botão, o Falkon registra no stderr:

```
qml: ... No popup to show
```

Esse aviso vem do código do Falkon que tenta posicionar o popup do botão
(ausente de propósito, ver acima). Ele é **inofensivo**: o sinal `clicked` é
emitido normalmente e a ação de salvar é executada.
