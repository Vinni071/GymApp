# GymApp 🟢

**PWA de treino e alimentação gamificados, com foco em recomposição corporal.**

Acompanhe seus treinos, refeições, cardio, hábitos e evolução do peso em uma interface responsiva, em português, com pontos de experiência (XP), níveis e conquistas.

## Funcionalidades

- **Treino de musculação 5 vezes por semana:** Upper A, Lower A, Push, Pull e Lower B. Registro das séries, repetições e cargas.
- **Programa Atleta Híbrido (opcional):** cinco treinos com bi-sets, circuito e HIIT, mais três corridas intervaladas por semana com cronômetro guiado e zonas de frequência cardíaca.
- **Plano alimentar:** referência ajustável de 2.450 kcal e 180 g de proteína por dia; cardápio editável (quatro refeições sugeridas por padrão, com nome, horário, alimentos e macros ajustáveis) e registro de alimentos extras, com busca na tabela TACO (offline) e em produtos embalados do Open Food Facts (online, por nome ou código de barras).
- **Hidratação:** marcador de água na Dieta, com meta e horários ajustáveis (`lib/hydration.js`). Usa o mesmo valor de água do registro de atividade.
- **Gamificação:** XP por consistência, níveis, um título novo a cada 5 níveis e conquistas, sem premiar perda rápida de peso.
- **Progresso:** gráfico de peso, registros de cintura, acompanhamento de cardio, passos e hidratação.
- **Backup JSON:** exporte e importe os dados quando precisar trocar de dispositivo.
- **Compartilhar:** os botões na barra do topo e no Perfil enviam o link do app pelo menu do celular, ou copiam o link onde não há esse menu. Nenhum registro pessoal vai junto.
- **Uso offline:** service worker mantém a interface disponível após o primeiro carregamento em HTTPS.

> **Aviso:** os valores calóricos e as metas são referências iniciais, não orientação médica individualizada. Adapte-os com profissionais de saúde conforme sua evolução.

## Publicar no GitHub Pages

Não há etapa de compilação, banco de dados nem dependências externas.

1. Crie um repositório público no GitHub e envie os arquivos `index.html`, `manifest.webmanifest`, `sw.js`, `icon-192.png`, `icon-512.png` e `README.md` para a raiz da branch `main`.
2. Acesse **Settings → Pages** no repositório.
3. Em **Build and deployment**, escolha **Deploy from a branch**, depois **main** e **/(root)**, e clique em **Save**.
4. Abra `https://SEU_USUARIO.github.io/NOME_DO_REPOSITORIO/` após a publicação. Para a conta `Vinni071` e o repositório `GymApp`, o endereço esperado é `https://vinni071.github.io/GymApp/`.
5. No Android, abra o endereço no **Chrome** e use **Instalar app** ou **Adicionar à tela inicial** no menu. O navegador pode variar a opção apresentada.

O endereço só funcionará depois que o GitHub Pages estiver habilitado e a publicação terminar.

## Desenvolvimento local

Abra `index.html` diretamente no navegador para explorar a interface. Para testar instalação e cache PWA localmente, rode um servidor HTTP local, por exemplo:

```bash
python3 -m http.server 8000
```

Depois abra `http://localhost:8000/`. Service workers funcionam em `localhost` ou em HTTPS.

### Testes e cache offline

A lógica de treino (sugestões de carga, recordes, histórico, lembrete de backup e migração dos dados) fica em `lib/training.js` e tem testes com o executor nativo do Node, sem dependências:

```bash
npm test
```

Depois de alterar ou adicionar arquivos, regenere a lista de cache do service worker. O nome do cache é um hash do conteúdo, então quem já instalou o app recebe a nova versão:

```bash
npm run build:sw
```

O app abre sempre pela cópia salva no aparelho e baixa a versão nova em segundo plano; ela passa a valer na abertura seguinte. Em **Meu perfil → Uso offline**, o botão **Baixar tudo para offline** salva as animações da biblioteca que não vêm na instalação (`offline.js`).

## Privacidade

- Os registros pessoais são mantidos no `localStorage` do navegador, **não são enviados ao repositório nem ao GitHub Pages**.
- A busca de produtos embalados envia ao Open Food Facts só o termo buscado ou o código de barras. A câmera usada para ler o código não grava nem envia imagens; a leitura acontece no aparelho.
- O controle do Spotify é opcional. Depois de conectado, o app envia ao Spotify só os comandos do player e lê o que está tocando, com o Início aberto. O acesso fica neste navegador (`projeto85_spotify`) e não entra no backup JSON.
- O aplicativo não tem autenticação nem sincronização entre dispositivos.
- Se os dados do navegador forem apagados, os registros podem ser perdidos. Faça backups JSON periodicamente.
- Como o repositório é público, o código e as metas padrão embutidas no app ficam visíveis publicamente; **seus registros pessoais futuros não são publicados automaticamente**.

## Estrutura de arquivos

```text
GymApp/
├── index.html              # interface, estilos e lógica
├── manifest.webmanifest    # metadados de instalação PWA
├── sw.js                   # cache para uso offline
├── icon-192.png            # ícone 192 × 192
├── icon-512.png            # ícone 512 × 512
├── README.md               # documentação do repositório
└── COMO_USAR.md            # guia detalhado em português
```

## Interface v5

A navegação foi refeita com um início visual, banner fotográfico, seletor de dias e cartões compactos. Em Treinos, toque no exercício para abrir a foto do equipamento e o registro de séries. A busca encontra exercícios por nome ou equipamento. Dieta reúne o resumo nutricional e os cartões das refeições.

Os dados continuam na chave original de armazenamento local. O redesign preserva perfil, treinos, cargas, refeições, pesagens, XP e backups. As fotos dos exercícios e o banner são incluídos no cache offline do PWA.

### Créditos das imagens

- Banner: [Unsplash](https://images.unsplash.com/photo-1581009146145-b5ef050c2e1e). Arquivo servido localmente; fotografia ilustrativa, sem associação com o aplicativo.
- Exercícios: [free-exercise-db](https://github.com/yuhonas/free-exercise-db), sob Unlicense. Fontes individuais registradas em `EXERCISE_MEDIA` no `app.js`. Imagens ilustrativas; equipamentos podem variar entre academias.


## Tabela de alimentos

O registro de alimentos avulsos busca em duas fontes e preenche calorias e macros para a quantidade informada. Os valores sempre podem ser ajustados antes de salvar.

- **TACO**: Tabela Brasileira de Composição de Alimentos, 4ª edição. NEPA/UNICAMP, Campinas, 2011. Os 597 alimentos ficam em `lib/taco.js` e funcionam offline. A tabela permite a reprodução, total ou parcial, desde que citada a fonte. Os dados foram extraídos do repositório `brolesi/taco` (commit `b800c910dfc9d2e8e6bab45dd42e5b8f5167b466`). Traços ("Tr") viraram 0; valores que a tabela não publica ficam em branco, nunca como 0.
- **Open Food Facts**: produtos embalados, buscados online por nome ou código de barras ([world.openfoodfacts.org](https://world.openfoodfacts.org/)). Os dados estão sob a licença [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/1-0/) e são preenchidos por voluntários, por isso o app pede para conferir com o rótulo. A leitura pela câmera usa a API `BarcodeDetector`, disponível no Chrome para Android; nos outros navegadores, digite os números do código.

## Animações dos exercícios

As demonstrações animadas vêm de [hasaneyldrm/exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset), revisão `7455efae41b330c265e7cd4b78dfa848e7ce5ebd`. As mídias permanecem em GIF, com resolução original de 180×180, disponíveis no cache offline. Fonte e identificador de cada animação constam em `EXERCISE_MEDIA` no `app.js`.

© Gym visual — https://gymvisual.com/

A licença MIT do dataset não cobre as mídias. Consulte `assets/EXERCISES-DATASET-LICENSE.txt` e `assets/EXERCISES-DATASET-NOTICE.md` e os termos da Gym visual.

A prancha usa a demonstração da versão com peso, identificada por uma nota; o plano mantém a prancha sem carga adicional. A elevação pélvica mantém a foto com banco e barra, pois não há GIF equivalente dessa variação no catálogo. O superman não tem demonstração no catálogo; a remada no TRX aparece com argolas e o recuo alternado, com halteres. As fotos anteriores são preservadas como alternativa caso alguma animação não carregue.

## Animações da interface

A navegação acompanha a direção da troca de aba. Nos treinos, um indicador acompanha o dia selecionado e as cartas de reposição entram em sequência. Ao escolher uma carta, ela se eleva e recebe uma marca de seleção.

Ao concluir a última série, uma marca de conclusão aparece no exercício. **Recolher todos** fecha os exercícios em sequência. O registro de refeições, a conclusão do treino e a troca de tema também têm transições curtas.

A camada `motion.js` respeita a preferência do sistema por movimento reduzido. As ações e o salvamento dos registros acontecem imediatamente, sem aguardar a conclusão dos efeitos. O arquivo também faz parte do cache offline do PWA.

## Programas prontos

`lib/programs.js` guarda os programas prontos. Hoje há um, o **Atleta Híbrido**, ativado em **Editar plano de treino → Programas prontos**. O plano anterior fica guardado em `db.plan.previous` e volta com **Voltar ao meu plano**; o histórico não muda.

- **Blocos** (`blocks` no treino): `biset`, `dropset` (série pesada seguida da leve) e `circuit`. Ao marcar uma série, o app abre o próximo exercício do bloco e só inicia o descanso no fim da volta. Se uma edição do plano separar os exercícios, o bloco deixa de existir e eles voltam a ser séries comuns.
- **Cronômetro de intervalos** (`interval-timer.js`): usado nas corridas e no HIIT. Conta pelo relógio, então recupera o tempo se a aba ficar parada ou for recarregada. No HIIT, marca as séries sozinho.
- **Corridas** (`db.runs`): ficam separadas da musculação. Uma corrida concluída soma seus minutos ao cardio do dia.
- **Zonas:** calculadas pela FCmáx informada ou pela estimativa 220 − idade.

## Controle do Spotify

O cartão do Spotify no Início abre o Spotify e, depois de conectado, mostra a música atual com os botões anterior, tocar/pausar e próxima (`spotify.js` e `lib/spotify.js`). Ele usa a Web API com login PKCE, sem servidor e sem chave secreta.

- Exige conta **Premium** e um **Client ID** criado em [developer.spotify.com/dashboard](https://developer.spotify.com/dashboard), com **Web API** marcada e o endereço do app em **Redirect URI**, por exemplo `https://vinni071.github.io/GymApp/`. O endereço precisa ser idêntico, com a barra no fim.
- Controla o aparelho em que o Spotify está ativo. Sem nenhum ativo, **Tocar** usa o único disponível; se houver mais de um, é preciso abrir o Spotify e escolher.
- O Spotify não avisa quando a música muda: o app consulta a cada 10 s, só com o Início visível.
- Para testar localmente, use `http://127.0.0.1:8000/`; o Spotify não aceita `localhost`.

## Pular um treino de pernas

Nos treinos Lower A e Lower B, o botão **Pular leg day** troca o treino daquele dia por **Upper A**, com exercícios, GIFs e registro de séries disponíveis imediatamente. A troca vale apenas para a data selecionada e também funciona em reposições de pernas no fim de semana. Séries e notas de pernas e upper são guardadas separadamente; **Desfazer troca e voltar ao leg day** restaura os registros de pernas, e uma nova troca recupera os registros de upper. Após concluir, reabra o treino antes de desfazer a troca. Trocar o treino não dá XP; concluir o treino ativo rende os mesmos 80 XP do dia. A escolha aparece no Início, no calendário e nas cartas de reposição, persiste no dispositivo e acompanha o backup JSON. Dias marcados como pulados em versões anteriores oferecem as opções de treinar upper ou retomar pernas.

## Reposição no fim de semana

Em **Treinos**, selecione **Sábado** ou **Domingo** em **Repor no fim de semana**. Os treinos não concluídos daquela semana aparecem como cartas, com o dia original, grupo muscular e quantidade de exercícios. Toque em uma carta e depois em **Confirmar reposição**. É possível reservar um treino por dia; uma carta já reservada não aparece no outro dia.

O treino escolhido abre no dia da reposição e usa os mesmos exercícios, com novas séries para registrar. Os registros do dia original são preservados, e a conclusão e os 80 XP ficam na data em que a reposição foi feita. Agendamentos futuros liberam os campos no dia escolhido. Antes de começar a registrar, use **Trocar carta** para cancelar a reserva e escolher outra. As reposições ficam salvas no dispositivo e acompanham o backup JSON.
