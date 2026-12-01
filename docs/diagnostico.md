# Diagnóstico

## Logs de depuração

O plugin registra cada etapa do fluxo no **stderr do Falkon**, com o prefixo
`[ZoteroSaver]`:

```
[ZoteroSaver] extract.js carregado: 6521 caracteres
[ZoteroSaver] savePage: url=https://...
[ZoteroSaver] exec(metadata): tipo=string tamanho=1234
[ZoteroSaver] exec(html): 456789 caracteres
[ZoteroSaver] metadados: highwire=12 campos, dc=sim, og=sim, jsonld.types=ScholarlyArticle, extração falhou=false
[ZoteroSaver] ping ok
[ZoteroSaver] detect: 1 translators, topo=Embedded Metadata
[ZoteroSaver] caminho de salvamento: items
[ZoteroSaver] saveItems: itemType=journalArticle, title=...
```

Para ver os logs, feche o Falkon e inicie-o a partir de um terminal:

```bash
falkon
```

Os logs aparecem no terminal conforme você usa o plugin.

!!! note
    Os logs ficam ativados pela flag `debugEnabled: true` no início do
    `main.qml`. Depois de validado o funcionamento, você pode mudá-la para
    `false` e reinstalar.

## Problemas comuns

### O plugin não aparece em Preferências → Extensões

- Confira se o diretório `~/.local/share/falkon/plugins/zoterosaver/`
  contém `metadata.desktop` **e** `main.qml`;
- Confira se `metadata.desktop` tem `X-Falkon-Type=Extension/Qml`;
- Reinicie o Falkon depois de copiar os arquivos.

### Sempre salva como snapshot

Rode o Falkon pelo terminal e observe os logs `[ZoteroSaver]`:

- `extração falhou=true` → o `execJavaScript` de metadados falhou (timeout ou
  página com CSP restritiva). A notificação também indicará a falha;
- `highwire=0 campos` e sem JSON-LD/DC/OG → a página realmente não tem
  metadados embutidos; snapshot é o comportamento correto;
- `exec(html): sem resultado` → apenas o HTML falhou; isso não impede o
  salvamento de itens quando há metadados.

### "O Zotero não está respondendo"

- Abra o **Zotero desktop** e tente novamente;
- Confira se o servidor local responde:
  `curl -s -X POST http://127.0.0.1:23119/connector/ping -d '{}'` deve
  retornar JSON.

### O botão aparece sem ícone

Versões do Falkon sem o workaround de popup aplicam o ícone somente com
`popup` definido — o plugin já contorna isso (ver
[Como funciona](como-funciona.md#o-icone-do-botao-e-o-workaround-do-popup)).
Se ainda assim o ícone não aparecer, rode o Falkon pelo terminal e procure
avisos de QML na inicialização.

### Cache do perfil

Se o plugin se comportar de forma estranha após atualizar, limpe o cache do
perfil (`~/.cache/falkon/`) e reinicie o Falkon.
