# Uso

## Salvando uma página

1. Abra o **Zotero desktop** (obrigatório — o plugin fala com o servidor
   local do Zotero; se ele estiver fechado, o plugin avisa);
2. No Falkon, navegue até a página que deseja salvar;
3. Clique no botão **Salvar no Zotero** na barra de navegação;
4. Aguarde a notificação de confirmação.

## Notificações

O resultado de cada tentativa aparece como notificação do Falkon:

| Notificação | Significado |
|---|---|
| `Item salvo no Zotero (translator: ...)` | Item criado com metadados; o nome indica o translator detectado pelo Zotero para aquela página |
| `Item salvo no Zotero!` | Item criado com metadados, sem translator identificado |
| `Página salva como snapshot no Zotero.` | A página não tinha metadados aproveitáveis; foi salva como captura (snapshot) |
| `Página salva como snapshot (falha ao extrair metadados).` | A extração falhou; a página foi salva como snapshot mesmo assim |
| `O Zotero não está respondendo...` | Zotero desktop fechado ou inacessível — abra o Zotero e tente de novo |

## Tipos de item criados

Quando a página tem metadados embutidos, o plugin decide o tipo do item assim:

- **Artigo de periódico** (`journalArticle`) — quando a página informa uma
  revista (`citation_journal_title`), um DOI ou JSON-LD `ScholarlyArticle`.
  Preenche volume, fascículo, páginas, ISSN e resumo quando disponíveis;
- **Livro** (`book`) — quando há ISBN (`citation_isbn`) ou JSON-LD `Book`.
  Preenche editora e ISBN;
- **Página web** (`webpage`) — padrão para o restante.

Autores no formato `Sobrenome, Nome` são separados em dois campos; nomes sem
vírgula (e organizações) ficam em campo único. Palavras-chave
(`citation_keywords`) viram tags, e um link de PDF embutido
(`citation_pdf_url`) é anexado ao item.

## Comportamento de snapshot

Sem metadados aproveitáveis, o plugin salva a página via
`/connector/saveSnapshot` — o mesmo mecanismo do conector oficial quando
nenhum translator se aplica. O Zotero cria um item de página web com uma
captura do conteúdo, na coleção atualmente selecionada no Zotero desktop.

!!! tip
    O item é sempre salvo na **coleção selecionada** no Zotero desktop no
    momento do clique — igual ao conector oficial.
