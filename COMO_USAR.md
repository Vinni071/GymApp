# GymApp — Treino e dieta gamificados

Aplicativo web feito para seu planejamento inicial de recomposição corporal:
- Peso inicial: 110 kg; meta pessoal: 85 kg.
- Musculação: 5 dias por semana (Upper A, Lower A, Push, Pull, Lower B).
- Alimentação: referência de ~2.450 kcal/dia, 180 g de proteína, 275 g de carboidratos, 70 g de gordura.
- Cardio e passos: progressivos e ajustáveis.

## Como usar imediatamente
Abra `index.html` em um navegador (Chrome, Edge, Safari ou Firefox). Os controles não precisam de conexão com a internet. Caso você use apenas o arquivo HTML isolado, ele também pode ser aberto sem os demais arquivos do pacote.

## Como instalar como aplicativo no Android
Para instalação PWA confiável, os arquivos devem estar hospedados em um site HTTPS, por exemplo GitHub Pages.
1. Crie um repositório no GitHub.
2. Envie **todos os arquivos desta pasta** para a raiz do repositório (`index.html`, `manifest.webmanifest`, `sw.js` e os ícones).
3. Nas configurações do repositório, em **Pages**, escolha publicar a branch `main` a partir da pasta `/ (root)`.
4. Abra o endereço HTTPS gerado pelo GitHub Pages no Chrome para Android.
5. No menu do Chrome, selecione **Instalar app** ou **Adicionar à tela inicial** (o texto pode variar).

O app usa cache offline quando instalado pela web e armazena registros no `localStorage` do navegador. Um link público do GitHub Pages disponibiliza os arquivos do aplicativo para quem souber o endereço; os registros locais não são enviados ao GitHub automaticamente.

## Programa Atleta Híbrido
1. Abra **Perfil → Editar plano de treino**, desça até **Programas prontos** e toque em **Usar programa**. Seu plano atual fica guardado.
2. Nos bi-sets e circuitos, marque a série: o app abre o próximo exercício e só conta o descanso no fim da volta.
3. No Treino D (HIIT), toque em **Iniciar guiado**: o cronômetro troca de exercício a cada 20 s e marca as séries.
4. Terça, quinta e sábado têm corrida. Toque em **Iniciar corrida** e deixe a tela ligada para ouvir os avisos.
5. Em **Ajustar**, no cartão da corrida, informe sua idade ou sua FCmáx para as zonas ficarem certas.

## Controlar o Spotify
Precisa de conta Premium. No **Início**, toque em **Controlar** no cartão do Spotify e siga os quatro passos da tela; é uma vez só. Depois, comece uma música no Spotify e use os botões anterior, tocar/pausar e próxima no próprio cartão. Para desconectar: **Perfil → Controle do Spotify**.

## Cardápio editável
Na aba **Dieta**, toque em **Editar** ao lado de "Seu cardápio" (ou em **Meu perfil > Editar cardápio**). Dá para mudar nome, horário, alimentos, calorias e macros de cada refeição, trocar o ícone, mudar a ordem, adicionar até oito refeições ou remover as que não usa. As alterações são salvas na hora, e o quadro "Total do cardápio" compara a soma com as metas do perfil. Refeições já marcadas guardam os valores do dia em que foram marcadas, então editar o cardápio não muda o histórico. **Restaurar padrão** volta às quatro refeições originais.

## Hidratação
Na aba **Dieta**, toque em **Copo**, **Caneca** ou **Garrafa** a cada vez que beber água; **Desfazer** remove o último registro. Os horários mostram quanto já deveria ter bebido até ali: toque em um deles para marcar o total. Em **Rotina**, ajuste a meta, o primeiro e o último horário e o intervalo. O app mostra se você está em dia quando está aberto; ele não envia lembretes com o app fechado.

## Compartilhar com amigos
Toque no ícone de compartilhar, no topo de qualquer aba, ou em **Compartilhar app**, no **Perfil**, e escolha a conversa. Só o link é enviado: cada pessoa começa com os próprios registros, no próprio aparelho.

## Backups e privacidade
Em **Meu perfil > Exportar backup JSON** você salva seu histórico. Para restaurar, use **Importar backup**. Os dados não são sincronizados entre dispositivos e poderão ser perdidos ao limpar dados do navegador ou usar aba anônima. Recomenda-se exportar periodicamente.

## Como funciona a gamificação
- Concluir treino: 80 XP (o mesmo treino do mesmo dia não pontua duas vezes).
- Marcar refeição: 10 XP, e bônus de 15 XP por registrar quatro refeições no mesmo dia (ou todas, se o cardápio tiver menos de quatro).
- Registrar cardio de 20+ minutos: 15 XP por dia.
- Atingir a meta de passos: 10 XP por dia.
- Atingir a meta de água: 5 XP por dia. A meta começa em 2 L e muda em **Dieta → Hidratação → Rotina**; dias passados mantêm a meta que tinham.
- Pesagens adicionadas: 10 XP por registro, sem premiar o peso perdido.
- A cada 250 XP: novo nível. A cada 5 níveis, até o 100, um título novo; veja em **Perfil → Ver títulos**. Há oito conquistas desbloqueáveis.

## Cuidados
As calorias e os macros por refeição são estimativas ilustrativas, não cálculos clínicos. Marque uma refeição apenas se realmente a consumiu. As metas de calorias e peso são referências a ajustar conforme resultados reais e acompanhamento profissional. Evite acelerar o emagrecimento às custas de sua saúde.