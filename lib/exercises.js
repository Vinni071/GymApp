/* Exercise library for building custom plans, grouped by main muscle.
   Entry: [id, name, equipment, default reps, timed?]. Timed exercises record seconds instead of reps.
   Ids of the default plan's exercises are reused, so their media and history stay linked. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GymExercises = api;
})(typeof self !== 'undefined' ? self : this, () => {
  'use strict';

  const GROUPS = {
    'Peito': [
      ['supino-reto', 'Supino reto (barra ou máquina)', 'Barra', '6–10'],
      ['supino-reto-halteres', 'Supino reto com halteres', 'Halteres', '8–12'],
      ['supino-inclinado', 'Supino inclinado com halteres', 'Halteres', '8–12'],
      ['supino-inclinado-barra', 'Supino inclinado com barra', 'Barra', '6–10'],
      ['supino-inclinado-maquina', 'Supino inclinado na máquina', 'Máquina', '8–12'],
      ['supino-declinado', 'Supino declinado com barra', 'Barra', '6–10'],
      ['supino-declinado-halteres', 'Supino declinado com halteres', 'Halteres', '8–12'],
      ['supino-smith', 'Supino reto no Smith', 'Smith', '8–12'],
      ['supino-inclinado-smith', 'Supino inclinado no Smith', 'Smith', '8–12'],
      ['chest-press', 'Chest press na máquina', 'Máquina', '8–12'],
      ['supino-neutro-halteres', 'Supino com halteres pegada neutra', 'Halteres', '8–12'],
      ['crucifixo-halteres', 'Crucifixo reto com halteres', 'Halteres', '10–15'],
      ['crucifixo-inclinado', 'Crucifixo inclinado com halteres', 'Halteres', '10–15'],
      ['crucifixo-cabo', 'Crucifixo no cabo', 'Polia', '12–15'],
      ['crossover-alto', 'Crossover polia alta', 'Polia', '12–15'],
      ['crossover-baixo', 'Crossover polia baixa', 'Polia', '12–15'],
      ['peck-deck', 'Peck deck (voador)', 'Máquina', '12–15'],
      ['pullover-halter', 'Pullover com halter', 'Halteres', '10–12'],
      ['flexao', 'Flexão de braço', 'Peso corporal', '10–20'],
      ['flexao-inclinada', 'Flexão inclinada (mãos elevadas)', 'Peso corporal', '12–20'],
      ['flexao-declinada', 'Flexão declinada (pés elevados)', 'Peso corporal', '8–15'],
      ['paralelas-peito', 'Paralelas com tronco inclinado', 'Peso corporal', '6–12'],
      ['svend-press', 'Svend press com anilha', 'Anilha', '12–15'],
      ['flexao-militar', 'Flexão militar (cotovelos junto ao corpo)', 'Peso corporal', '8–15']
    ],
    'Costas': [
      ['puxada-frontal', 'Puxada frontal na polia', 'Polia', '8–12'],
      ['puxada-neutra', 'Puxada alta pegada neutra', 'Polia', '8–12'],
      ['puxada-supinada', 'Puxada pegada supinada', 'Polia', '8–12'],
      ['puxada-unilateral', 'Puxada unilateral na polia', 'Polia', '10–12'],
      ['barra-fixa', 'Barra fixa (pronada)', 'Peso corporal', '5–10'],
      ['barra-fixa-supinada', 'Barra fixa supinada (chin-up)', 'Peso corporal', '5–10'],
      ['barra-fixa-assistida', 'Barra fixa assistida', 'Máquina', '8–12'],
      ['remada-curvada', 'Remada curvada com barra', 'Barra', '6–10'],
      ['remada-curvada-supinada', 'Remada curvada supinada', 'Barra', '8–10'],
      ['remada-cavalinho', 'Remada cavalinho (T-bar)', 'Barra', '8–12'],
      ['remada-pendlay', 'Remada Pendlay', 'Barra', '5–8'],
      ['remada-apoiada', 'Remada com apoio para o peito', 'Halteres', '8–12'],
      ['remada-unilateral', 'Remada unilateral com halter', 'Halteres', '8–12'],
      ['remada-baixa', 'Remada baixa na polia', 'Polia', '10–12'],
      ['remada-maquina', 'Remada na máquina (articulada)', 'Máquina', '8–12'],
      ['remada-alta-polia', 'Remada alta na polia (face pull)', 'Polia', '12–15'],
      ['remada-invertida', 'Remada invertida (australiana)', 'Peso corporal', '8–15'],
      ['remada-smith', 'Remada curvada no Smith', 'Smith', '8–12'],
      ['pulldown-braco-reto', 'Pulldown com braços estendidos', 'Polia', '12–15'],
      ['levantamento-terra', 'Levantamento terra', 'Barra', '4–6'],
      ['rack-pull', 'Rack pull', 'Barra', '5–8'],
      ['hiperextensao', 'Hiperextensão lombar (banco romano)', 'Peso corporal', '12–15'],
      ['good-morning', 'Good morning', 'Barra', '8–12'],
      ['encolhimento-barra', 'Encolhimento com barra', 'Barra', '10–15'],
      ['encolhimento-halteres', 'Encolhimento com halteres', 'Halteres', '10–15'],
      ['remada-cavalinho-leve', 'Remada cavalinho, série leve', 'Barra', '12–15'],
      ['remada-halteres', 'Remada curvada com halteres', 'Halteres', '8–15'],
      ['remada-trx', 'Remada no TRX', 'Fita de suspensão', '10–15'],
      ['superman', 'Superman', 'Peso corporal', '10–20']
    ],
    'Ombros': [
      ['desenvolvimento', 'Desenvolvimento de ombros', 'Halteres', '8–12'],
      ['desenvolvimento-barra', 'Desenvolvimento militar com barra', 'Barra', '6–10'],
      ['desenvolvimento-maquina', 'Desenvolvimento na máquina', 'Máquina', '8–12'],
      ['desenvolvimento-smith', 'Desenvolvimento no Smith', 'Smith', '8–12'],
      ['desenvolvimento-arnold', 'Desenvolvimento Arnold', 'Halteres', '8–12'],
      ['landmine-press', 'Landmine press', 'Barra', '8–12'],
      ['elevacao-lateral', 'Elevação lateral', 'Halteres', '12–20'],
      ['lateral-push', 'Elevação lateral (dia de push)', 'Halteres', '12–20'],
      ['elevacao-lateral-cabo', 'Elevação lateral no cabo', 'Polia', '12–20'],
      ['elevacao-lateral-maquina', 'Elevação lateral na máquina', 'Máquina', '12–20'],
      ['elevacao-lateral-inclinada', 'Elevação lateral deitado inclinado', 'Halteres', '12–20'],
      ['elevacao-frontal', 'Elevação frontal com halteres', 'Halteres', '10–15'],
      ['elevacao-frontal-anilha', 'Elevação frontal com anilha', 'Anilha', '10–15'],
      ['elevacao-frontal-cabo', 'Elevação frontal no cabo', 'Polia', '10–15'],
      ['crucifixo-inverso', 'Crucifixo inverso', 'Halteres', '12–20'],
      ['crucifixo-inverso-maquina', 'Crucifixo inverso na máquina', 'Máquina', '12–20'],
      ['crucifixo-inverso-cabo', 'Crucifixo inverso no cabo', 'Polia', '12–20'],
      ['face-pull', 'Face pull com corda', 'Polia', '12–20'],
      ['remada-alta', 'Remada alta com barra', 'Barra', '10–12'],
      ['rotacao-externa-cabo', 'Rotação externa no cabo', 'Polia', '12–15'],
      ['y-raise', 'Y-raise no banco inclinado', 'Halteres', '12–15'],
      ['crucifixo-inverso-halteres', 'Crucifixo invertido com halteres', 'Halteres', '12–15']
    ],
    'Bíceps': [
      ['rosca-direta', 'Rosca direta', 'Barra', '10–15'],
      ['rosca-barra-w', 'Rosca direta com barra W', 'Barra', '8–12'],
      ['rosca-alternada', 'Rosca alternada', 'Halteres', '8–12'],
      ['rosca-martelo', 'Rosca martelo', 'Halteres', '10–15'],
      ['rosca-martelo-corda', 'Rosca martelo na corda', 'Polia', '10–15'],
      ['rosca-scott', 'Rosca Scott com barra', 'Barra', '8–12'],
      ['rosca-scott-maquina', 'Rosca Scott na máquina', 'Máquina', '10–12'],
      ['rosca-concentrada', 'Rosca concentrada', 'Halteres', '10–15'],
      ['rosca-inclinada', 'Rosca no banco inclinado', 'Halteres', '10–12'],
      ['rosca-cabo', 'Rosca direta no cabo', 'Polia', '10–15'],
      ['rosca-bayesian', 'Rosca no cabo por trás (bayesian)', 'Polia', '10–15'],
      ['rosca-spider', 'Rosca spider', 'Halteres', '10–15'],
      ['rosca-21', 'Rosca 21', 'Barra', '21'],
      ['rosca-inversa', 'Rosca inversa (pegada pronada)', 'Barra', '10–15']
    ],
    'Tríceps': [
      ['triceps-corda', 'Tríceps na corda', 'Polia', '10–15'],
      ['triceps-polia', 'Tríceps na polia (barra)', 'Polia', '10–15'],
      ['triceps-polia-unilateral', 'Tríceps unilateral na polia', 'Polia', '12–15'],
      ['triceps-testa', 'Tríceps testa com barra W', 'Barra', '8–12'],
      ['triceps-testa-halteres', 'Tríceps testa com halteres', 'Halteres', '10–12'],
      ['triceps-frances', 'Tríceps francês com halter', 'Halteres', '10–12'],
      ['triceps-overhead-cabo', 'Tríceps acima da cabeça no cabo', 'Polia', '10–15'],
      ['triceps-coice', 'Tríceps coice', 'Halteres', '12–15'],
      ['triceps-banco', 'Mergulho no banco', 'Peso corporal', '10–20'],
      ['paralelas', 'Paralelas (mergulho)', 'Peso corporal', '6–12'],
      ['triceps-maquina', 'Tríceps na máquina (dip machine)', 'Máquina', '10–12'],
      ['supino-fechado', 'Supino pegada fechada', 'Barra', '6–10'],
      ['flexao-diamante', 'Flexão diamante', 'Peso corporal', '8–15']
    ],
    'Antebraço': [
      ['rosca-punho', 'Rosca de punho', 'Barra', '15–20'],
      ['rosca-punho-inversa', 'Rosca de punho inversa', 'Barra', '15–20'],
      ['farmer-walk', 'Caminhada do fazendeiro (segundos)', 'Halteres', '30–45', true],
      ['dead-hang', 'Suspensão na barra (segundos)', 'Peso corporal', '20–40', true]
    ],
    'Quadríceps': [
      ['agachamento-livre', 'Agachamento livre com barra', 'Barra', '5–8'],
      ['agachamento-frontal', 'Agachamento frontal', 'Barra', '5–8'],
      ['agachamento-smith', 'Agachamento no Smith', 'Smith', '8–12'],
      ['agachamento-goblet', 'Agachamento goblet', 'Halteres', '10–15'],
      ['agachamento-sumo', 'Agachamento sumô com halter', 'Halteres', '10–12'],
      ['hack', 'Agachamento hack ou Smith', 'Máquina', '8–10'],
      ['pendulum-squat', 'Agachamento pêndulo', 'Máquina', '8–12'],
      ['belt-squat', 'Belt squat', 'Máquina', '8–12'],
      ['leg-press', 'Leg press 45°', 'Máquina', '8–12'],
      ['leg-press-horizontal', 'Leg press horizontal', 'Máquina', '10–15'],
      ['extensora', 'Cadeira extensora', 'Máquina', '12–15'],
      ['extensora-unilateral', 'Cadeira extensora unilateral', 'Máquina', '12–15'],
      ['afundo', 'Afundo (passada parada)', 'Halteres', '8–12'],
      ['passada', 'Passada andando', 'Halteres', '10–12'],
      ['bulgaro', 'Agachamento búlgaro', 'Halteres', '8–12'],
      ['afundo-smith', 'Afundo no Smith', 'Smith', '8–12'],
      ['step-up', 'Subida no banco (step-up)', 'Halteres', '10–12'],
      ['sissy-squat', 'Sissy squat', 'Peso corporal', '10–15'],
      ['agachamento-peso-corporal', 'Agachamento livre sem carga', 'Peso corporal', '15–25'],
      ['wall-sit', 'Cadeirinha na parede (segundos)', 'Peso corporal', '30–60', true],
      ['recuo-alternado', 'Recuo alternado', 'Peso corporal ou halteres', '10–15']
    ],
    'Posteriores': [
      ['stiff', 'Stiff com halteres', 'Halteres', '8–10'],
      ['stiff-barra', 'Stiff com barra', 'Barra', '6–10'],
      ['terra-romeno', 'Levantamento terra romeno', 'Barra', '6–10'],
      ['stiff-unilateral', 'Stiff unilateral com halter', 'Halteres', '8–12'],
      ['mesa-flexora', 'Mesa flexora', 'Máquina', '10–15'],
      ['cadeira-flexora', 'Cadeira flexora', 'Máquina', '10–15'],
      ['flexora-em-pe', 'Flexora em pé unilateral', 'Máquina', '10–15'],
      ['nordic-curl', 'Flexão nórdica', 'Peso corporal', '4–8'],
      ['flexao-joelho-bola', 'Flexão de joelhos na bola suíça', 'Peso corporal', '10–15'],
      ['terra-sumo', 'Levantamento terra sumô', 'Barra', '4–6']
    ],
    'Glúteos': [
      ['elevacao-pelvica', 'Elevação pélvica', 'Barra', '8–12'],
      ['elevacao-pelvica-maquina', 'Elevação pélvica na máquina', 'Máquina', '10–12'],
      ['ponte-gluteo', 'Ponte de glúteo no solo', 'Peso corporal', '12–20'],
      ['gluteo-cabo', 'Glúteo no cabo (coice)', 'Polia', '12–15'],
      ['gluteo-maquina', 'Glúteo na máquina (coice)', 'Máquina', '12–15'],
      ['abducao-maquina', 'Cadeira abdutora', 'Máquina', '15–20'],
      ['adutora', 'Cadeira adutora', 'Máquina', '12–15'],
      ['abducao-cabo', 'Abdução de quadril no cabo', 'Polia', '12–15'],
      ['abducao-elastico', 'Abdução com elástico (caminhada lateral)', 'Elástico', '15–20'],
      ['pull-through', 'Pull through no cabo', 'Polia', '12–15'],
      ['kettlebell-swing', 'Kettlebell swing', 'Kettlebell', '15–20'],
      ['agachamento-sumo-barra', 'Agachamento sumô com barra', 'Barra', '8–12']
    ],
    'Panturrilha': [
      ['panturrilha-pe', 'Panturrilha em pé', 'Máquina', '12–20'],
      ['panturrilha-sentado', 'Panturrilha sentada', 'Máquina', '12–20'],
      ['panturrilha-leg-press', 'Panturrilha no leg press', 'Máquina', '12–20'],
      ['panturrilha-smith', 'Panturrilha no Smith', 'Smith', '12–20'],
      ['panturrilha-unilateral', 'Panturrilha unilateral com halter', 'Halteres', '12–20'],
      ['tibial', 'Elevação de tibial (dorsiflexão)', 'Peso corporal', '15–25']
    ],
    'Abdômen e core': [
      ['prancha', 'Prancha abdominal (segundos)', 'Peso corporal', '30–45', true],
      ['prancha-lateral', 'Prancha lateral (segundos)', 'Peso corporal', '20–40', true],
      ['abdominal-polia', 'Abdominal na polia', 'Polia', '10–15'],
      ['abdominal-maquina', 'Abdominal na máquina', 'Máquina', '10–15'],
      ['hiit-crunch', 'Crunch em intervalo (segundos)', 'Peso corporal', '20–40', true],
      ['hiit-elevacao-pernas', 'Elevação de pernas, joelhos flexionados (segundos)', 'Peso corporal', '20–40', true],
      ['hiit-remador', 'Abdominal remador em intervalo (segundos)', 'Peso corporal', '20–40', true],
      ['abdominal-supra', 'Abdominal supra (crunch)', 'Peso corporal', '15–25'],
      ['abdominal-infra', 'Abdominal infra (elevação de pernas no solo)', 'Peso corporal', '12–20'],
      ['elevacao-pernas-barra', 'Elevação de pernas na barra', 'Peso corporal', '8–15'],
      ['elevacao-joelhos-paralela', 'Elevação de joelhos na paralela', 'Peso corporal', '10–15'],
      ['abdominal-bicicleta', 'Abdominal bicicleta', 'Peso corporal', '20–30'],
      ['abdominal-remador', 'Abdominal remador', 'Peso corporal', '12–20'],
      ['russian-twist', 'Rotação russa (russian twist)', 'Anilha', '20–30'],
      ['roda-abdominal', 'Roda abdominal (ab wheel)', 'Peso corporal', '8–12'],
      ['pallof-press', 'Pallof press no cabo', 'Polia', '10–12'],
      ['dead-bug', 'Dead bug', 'Peso corporal', '10–16'],
      ['hollow-hold', 'Hollow hold (segundos)', 'Peso corporal', '20–40', true],
      ['lenhador-cabo', 'Lenhador no cabo (woodchopper)', 'Polia', '10–15'],
      ['abdominal-declinado', 'Abdominal no banco declinado', 'Peso corporal', '10–15'],
      ['mountain-climber', 'Escalador (segundos)', 'Peso corporal', '30–45', true]
    ],
    'Condicionamento': [
      ['burpee', 'Burpee', 'Peso corporal', '10–15'],
      ['polichinelo', 'Polichinelo (segundos)', 'Peso corporal', '30–60', true],
      ['corda-naval', 'Corda naval (segundos)', 'Corda naval', '20–40', true],
      ['salto-caixa', 'Salto na caixa', 'Caixa', '8–12'],
      ['agachamento-salto', 'Agachamento com salto', 'Peso corporal', '10–15'],
      ['thruster', 'Thruster com barra', 'Barra', '10–12'],
      ['clean-press-kettlebell', 'Clean and press com kettlebell', 'Kettlebell', '8–10'],
      ['wall-ball', 'Wall ball', 'Bola', '12–15'],
      ['remo-ergometro', 'Remo ergômetro (segundos)', 'Máquina', '60–120', true],
      ['assault-bike', 'Air bike em intervalos (segundos)', 'Máquina', '20–40', true],
      ['pular-corda', 'Pular corda (segundos)', 'Corda', '45–90', true],
      ['empurrar-treno', 'Empurrar trenó (segundos)', 'Trenó', '20–40', true]
    ]
  };

  // Demonstration GIFs (180×180) from hasaneyldrm/exercises-dataset @ 7455efae, © Gym visual.
  // id -> [dataset id, dataset name, file in the dataset's videos/ folder]; stored as assets/animations/<dataset id>.gif
  const MEDIA = {"abdominal-bicicleta":["0003","air bike","0003-1ZFqTDN.gif"],"abdominal-declinado":["0277","decline crunch","0277-9Ap7miY.gif"],"abdominal-infra":["0620","lying leg raise flat bench","0620-WhuFnR7.gif"],"abdominal-maquina":["1452","lever seated crunch","1452-Wgaz7pm.gif"],"abdominal-supra":["0274","crunch floor","0274-TFqbd8t.gif"],"abducao-elastico":["0628","monster walk","0628-O95afRA.gif"],"abducao-maquina":["0597","lever seated hip abduction","0597-CHpahtl.gif"],"adutora":["0598","lever seated hip adduction","0598-oHsrypV.gif"],"afundo":["0336","dumbbell lunge","0336-RRWFUcw.gif"],"afundo-smith":["0768","smith single leg split squat","0768-wWFspEi.gif"],"agachamento-frontal":["0042","barbell front squat","0042-zG0zs85.gif"],"agachamento-goblet":["1760","dumbbell goblet squat","1760-yn8yg1r.gif"],"agachamento-livre":["0043","barbell full squat","0043-qXTaZnJ.gif"],"agachamento-peso-corporal":["3119","potty squat","3119-75Bgtjy.gif"],"agachamento-salto":["0514","jump squat","0514-LIlE5Tn.gif"],"agachamento-sumo-barra":["0124","barbell wide squat","0124-s7HX1BY.gif"],"barra-fixa":["0652","pull-up","0652-lBDjFxJ.gif"],"barra-fixa-assistida":["0017","assisted pull-up","0017-kiJ4Z2K.gif"],"barra-fixa-supinada":["1326","chin-up","1326-T2mxWqc.gif"],"bulgaro":["0410","dumbbell single leg split squat","0410-qx4fgX7.gif"],"burpee":["1160","burpee","1160-dK9394r.gif"],"clean-press-kettlebell":["0537","kettlebell one arm clean and jerk","0537-vzAxBtt.gif"],"corda-naval":["0128","battling ropes","0128-RJa4tCo.gif"],"crossover-alto":["0227","cable standing fly","0227-Pr9Rhf4.gif"],"crossover-baixo":["0179","cable low fly","0179-FVmZVhk.gif"],"crucifixo-halteres":["0308","dumbbell fly","0308-yz9nUhF.gif"],"crucifixo-inclinado":["0319","dumbbell incline fly","0319-ESOd5Pl.gif"],"crucifixo-inverso-cabo":["0225","cable standing cross-over high reverse fly","0225-P5p0j8B.gif"],"crucifixo-inverso-halteres":["0378","dumbbell rear fly","0378-8DiFDVA.gif"],"crucifixo-inverso-maquina":["0602","lever seated reverse fly","0602-myfUsKf.gif"],"dead-bug":["0276","dead bug","0276-iny3m5y.gif"],"desenvolvimento-arnold":["2137","dumbbell arnold press","2137-Xy4jlWA.gif"],"desenvolvimento-barra":["1456","barbell standing close grip military press","1456-wdRZISl.gif"],"desenvolvimento-maquina":["0603","lever shoulder press","0603-67n3r98.gif"],"desenvolvimento-smith":["0765","smith seated shoulder press","0765-xUwnBMT.gif"],"elevacao-frontal":["0310","dumbbell front raise","0310-3eGE2JC.gif"],"elevacao-frontal-anilha":["0834","weighted front raise","0834-e4aFmFY.gif"],"elevacao-frontal-cabo":["0162","cable front raise","0162-u2X71Np.gif"],"elevacao-lateral-cabo":["0192","cable one arm lateral raise","0192-wEulIzp.gif"],"elevacao-lateral-inclinada":["0323","dumbbell incline one arm lateral raise","0323-aTNKZiC.gif"],"elevacao-lateral-maquina":["0584","lever lateral raise","0584-dRTfGZT.gif"],"elevacao-pernas-barra":["0472","hanging leg raise","0472-I3tsCnC.gif"],"encolhimento-barra":["0095","barbell shrug","0095-dG7tG5y.gif"],"encolhimento-halteres":["0406","dumbbell shrug","0406-NJzBsGJ.gif"],"extensora-unilateral":["0585","lever leg extension","0585-my33uHU.gif"],"face-pull":["0203","cable rear delt row (with rope)","0203-wqNPGCg.gif"],"farmer-walk":["2133","farmers walk","2133-qPEzJjA.gif"],"flexao":["0662","push-up","0662-I4hDWkc.gif"],"flexao-declinada":["0279","decline push-up","0279-i5cEhka.gif"],"flexao-diamante":["0283","diamond push-up","0283-soIB2rj.gif"],"flexao-inclinada":["0493","incline push-up","0493-B1EVP9F.gif"],"flexao-militar":["0259","close-grip push-up","0259-x6KpKpq.gif"],"flexora-em-pe":["0795","standing single leg curl","0795-C5jncD2.gif"],"gluteo-cabo":["0860","cable kickback","0860-HEJ6DIX.gif"],"good-morning":["0044","barbell good morning","0044-XlZ4lAC.gif"],"hiit-crunch":["0274","crunch floor","0274-TFqbd8t.gif"],"hiit-elevacao-pernas":["0872","reverse crunch","0872-nCU1Ekp.gif"],"hiit-remador":["0456","flexion leg sit up (bent knee)","0456-AR0ig3o.gif"],"hiperextensao":["0489","hyperextension","0489-zhMwOwE.gif"],"kettlebell-swing":["0549","kettlebell swing","0549-UHJlbu3.gif"],"lenhador-cabo":["0243","cable twist","0243-aVs3BR3.gif"],"levantamento-terra":["0032","barbell deadlift","0032-ila4NZS.gif"],"mountain-climber":["0630","mountain climber","0630-RJgzwny.gif"],"nordic-curl":["0496","inverse leg curl (bench support)","0496-ms7tjSG.gif"],"pallof-press":["0979","band horizontal pallof press","0979-9pa4H5m.gif"],"panturrilha-leg-press":["1391","sled calf press on leg press","1391-ykHcWme.gif"],"panturrilha-smith":["0773","smith standing leg calf raise","0773-6MaEjVA.gif"],"panturrilha-unilateral":["0409","dumbbell single leg calf raise","0409-1kB3Wmk.gif"],"paralelas":["0814","triceps dip","0814-X6C6i5Y.gif"],"paralelas-peito":["0251","chest dip","0251-9WTm7dq.gif"],"passada":["1460","walking lunge","1460-IZVHb27.gif"],"peck-deck":["0596","lever seated fly","0596-v3xmPAR.gif"],"polichinelo":["3224","jack jump (male)","3224-1g5bPpA.gif"],"ponte-gluteo":["3013","low glute bridge on floor","3013-u0cNiij.gif"],"prancha-lateral":["0705","side bridge v. 2","0705-RKjH6Lt.gif"],"pular-corda":["2612","jump rope","2612-e1e76I2.gif"],"pull-through":["0196","cable pull through (with rope)","0196-OM46QHm.gif"],"pulldown-braco-reto":["0238","cable straight arm pulldown","0238-x69MAlq.gif"],"pullover-halter":["0375","dumbbell pullover","0375-9XjtHvS.gif"],"puxada-supinada":["0245","cable underhand pulldown","0245-xBYcQHj.gif"],"puxada-unilateral":["3563","cable one arm pulldown","3563-U5INZY6.gif"],"recuo-alternado":["0381","dumbbell rear lunge","0381-SSsBDwB.gif"],"remada-alta":["0120","barbell upright row","0120-UDlhcO8.gif"],"remada-alta-polia":["0203","cable rear delt row (with rope)","0203-wqNPGCg.gif"],"remada-cavalinho":["0606","lever t bar row","0606-aaXr7ld.gif"],"remada-cavalinho-leve":["0606","lever t bar row","0606-aaXr7ld.gif"],"remada-curvada":["0027","barbell bent over row","0027-eZyBC3j.gif"],"remada-curvada-supinada":["0118","barbell reverse grip bent over row","0118-SzX3uzM.gif"],"remada-halteres":["0293","dumbbell bent over row","0293-BJ0Hz5L.gif"],"remada-invertida":["0499","inverted row","0499-bZGHsAZ.gif"],"remada-maquina":["1350","lever seated row","1350-7I6LNUG.gif"],"remada-pendlay":["3017","barbell pendlay row","3017-r0z6xzQ.gif"],"remada-smith":["1359","smith bent over row","1359-ZX9UZmj.gif"],"remada-trx":["0808","suspended row","0808-4OaumBr.gif"],"roda-abdominal":["0857","wheel rollerout","0857-NAgVB3t.gif"],"rosca-21":["0031","barbell curl","0031-25GPyDY.gif"],"rosca-barra-w":["0447","ez barbell curl","0447-6TG6x2w.gif"],"rosca-cabo":["0868","cable curl","0868-G08RZcQ.gif"],"rosca-concentrada":["0297","dumbbell concentration curl","0297-gvsWLQw.gif"],"rosca-inclinada":["0318","dumbbell incline curl","0318-ae9UoXQ.gif"],"rosca-inversa":["0080","barbell reverse curl","0080-xNrS20v.gif"],"rosca-martelo-corda":["0165","cable hammer curl (with rope)","0165-HPlPoQA.gif"],"rosca-punho":["0126","barbell wrist curl","0126-82LxxkW.gif"],"rosca-punho-inversa":["0082","barbell reverse wrist curl","0082-LsZkfU6.gif"],"rosca-scott":["0070","barbell preacher curl","0070-qOgPVf6.gif"],"rosca-scott-maquina":["0592","lever preacher curl","0592-b6hQYMb.gif"],"rosca-spider":["0454","ez barbell spider curl","0454-Ye5Qxb0.gif"],"rotacao-externa-cabo":["0235","cable standing shoulder external rotation","0235-FWdVhcW.gif"],"russian-twist":["0846","weighted russian twist","0846-fZFZ704.gif"],"sissy-squat":["1489","sissy squat","1489-xdYPUtE.gif"],"step-up":["0431","dumbbell step-up","0431-aXtJhlg.gif"],"stiff-barra":["0116","barbell straight leg deadlift","0116-hrVQWvE.gif"],"stiff-unilateral":["1757","dumbbell single leg deadlift","1757-gKozT8X.gif"],"supino-declinado":["0033","barbell decline bench press","0033-GrO65fd.gif"],"supino-declinado-halteres":["0301","dumbbell decline bench press","0301-DwhEmmE.gif"],"supino-fechado":["0030","barbell close-grip bench press","0030-J6Dx1Mu.gif"],"supino-inclinado-barra":["0047","barbell incline bench press","0047-3TZduzM.gif"],"supino-inclinado-smith":["0757","smith incline bench press","0757-5v7KYld.gif"],"supino-neutro-halteres":["0352","dumbbell neutral grip bench press","0352-pP8wP2P.gif"],"supino-reto-halteres":["0289","dumbbell bench press","0289-SpYC0Kp.gif"],"supino-smith":["0748","smith bench press","0748-trqKQv2.gif"],"terra-romeno":["0085","barbell romanian deadlift","0085-wQ2c4XD.gif"],"terra-sumo":["0117","barbell sumo deadlift","0117-KgI0tqW.gif"],"thruster":["3305","barbell thruster","3305-f7Y9eDZ.gif"],"triceps-banco":["0129","bench dip (knees bent)","0129-RrLske5.gif"],"triceps-coice":["0333","dumbbell kickback","0333-W6PxUkg.gif"],"triceps-frances":["2188","dumbbell seated triceps extension","2188-kont8Ut.gif"],"triceps-maquina":["1451","lever seated dip","1451-BRImeP8.gif"],"triceps-overhead-cabo":["0194","cable overhead triceps extension (rope attachment)","0194-2IxROQ1.gif"],"triceps-polia-unilateral":["1723","cable one arm tricep pushdown","1723-qRZ5S1N.gif"],"triceps-testa":["0060","barbell lying triceps extension skull crusher","0060-h8LFzo9.gif"],"triceps-testa-halteres":["0351","dumbbell lying triceps extension","0351-mpKZGWz.gif"]};

  const LIST = Object.entries(GROUPS).flatMap(([group, items]) =>
    items.map(([id, name, equipment, reps, timed]) => ({ id, name, group, equipment, reps, timed: !!timed })));
  const BY_ID = new Map(LIST.map(entry => [entry.id, entry]));

  return {
    GROUPS: Object.keys(GROUPS),
    LIST,
    get: id => BY_ID.get(id) || null,
    isTimed: id => !!BY_ID.get(id)?.timed,
    MEDIA
  };
});
