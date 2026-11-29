// Kirby Food Drop

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const LARGURA = canvas.width;
const ALTURA = canvas.height;

// ---------- Estado do jogo ----------
let estado = 'titulo';   // 'titulo', 'modos', 'jogando' ou 'fim' (game over)
let modo = 0;            // 0 = Fácil, 1 = Médio, 2 = Difícil
let pontos = 0;
let vidas = 3;
let comendo = 0;
let recorde = 0;   // o valor real é carregado por modo em carregarRecorde()

// ---------- Modos de jogo (cada um ocupa uma coluna da tela de seleção) ----------
const MODOS = [
  { nome: 'Fácil', desc: ['Só cai', 'comida e', 'bomba'] },
  { nome: 'Médio', desc: ['Comida,', 'bombas,', 'escudo e', 'inimigos'] },
  { nome: 'Difícil', desc: ['Só bombas', 'e uma comida', 'por vez'] }
];
const LARGURA_COLUNA = LARGURA / 3;
const BOTAO_JOGAR = { x: LARGURA / 2 - 110, y: 400, w: 220, h: 70 };

const FACIL = 0, MEDIO = 1, DIFICIL = 2;   // nomes para os números dos modos

// ---------- Kirby e teclado ----------
const kirby = { x: LARGURA / 2, y: ALTURA - 62, raio: 34, vx: 0 };
const teclas = {};

// ---------- Itens que caem ----------
const COMIDAS = ['🍎', '🍰', '🍉', '🍓', '🍩', '🍔'];
let itens = [];
let tempoNovoItem = 1;

// ---------- Inalar (Espaço) ----------
let folego = 100;          // energia da inalação (0 a 100)
let semFolego = false;     // true quando zerou: só volta a inalar depois de recuperar 30
let inalando = false;

// ---------- Vento ----------
let vento = 0;         // força que o vento quer alcançar (negativo = esquerda)
let ventoAtual = 0;    // força real: muda aos poucos para o vento não "dar um tranco"
let tempoVento = 3;    // segundos até o vento mudar

// ---------- Bomba na boca e cuspe ----------
let bombaNaBoca = null;   // null = boca vazia; senão { tempo: segundos que faltam }
let cuspes = [];

// ---------- Falhas ----------
let falhas = 0;                     // comidas seguidas que caíram no chão
const PENALIDADE_FALHA = 5;         // pontos perdidos por comida no chão
const FALHAS_PARA_PERDER_VIDA = 5;

// ---------- Escudo (só no Médio) ----------
let escudo = 0;                    // segundos de escudo que ainda restam
const CHANCE_ESCUDO = 0.08;        // 8% dos itens do Médio são escudo

// ---------- Inimigos (só no Médio) ----------
let inimigos = [];
let tiros = [];
let tempoNovoInimigo = 12;         // segundos até o próximo inimigo aparecer

// ---------- Entrada ----------
addEventListener('keydown', (e) => {
  if (e.key.startsWith('Arrow')) e.preventDefault();
  if (e.key === ' ' && estado === 'jogando') e.preventDefault(); // espaço não rola a página durante o jogo
  teclas[e.key.toLowerCase()] = true;

  if (e.key.toLowerCase() === 'n') alternarMusica();

  if (estado === 'titulo' && e.key === 'Enter') {
    estado = 'modos';
  } else if (estado === 'modos') {
  if (['1', '2', '3'].includes(e.key)) iniciarJogo(Number(e.key) - 1);
  if (e.key === 'Escape') estado = 'titulo';
  } else if (estado === 'fim') {
  if (e.key === 'Enter') iniciarJogo();
  if (e.key.toLowerCase() === 'm') estado = 'titulo';
  }
  // cuspir a bomba que está na boca
  if ((e.key === 'ArrowDown' || e.key.toLowerCase() === 's') && estado === 'jogando' && bombaNaBoca) {
    cuspirBomba();
  }
});

addEventListener('keyup', (e) => {
  teclas[e.key.toLowerCase()] = false;
});

// Converte o clique (pixels da tela) para as coordenadas do canvas
function posicaoDoMouse(e) {
  const caixa = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - caixa.left) * LARGURA / caixa.width,
    y: (e.clientY - caixa.top) * ALTURA / caixa.height
  };
}

canvas.addEventListener('click', (e) => {
  const mouse = posicaoDoMouse(e);
  if (estado === 'titulo') {
    const b = BOTAO_JOGAR;
    if (mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h) estado = 'modos';
  } else if (estado === 'modos') {
    iniciarJogo(Math.min(2, Math.floor(mouse.x / LARGURA_COLUNA))); // 0, 1 ou 2 conforme a coluna
  } else if (estado === 'fim') {
    iniciarJogo();
  }
});

// Cada modo tem o seu recorde, salvo no navegador
function chaveRecorde() { return 'kirbyRecorde_' + modo; }
function carregarRecorde() { recorde = Number(localStorage.getItem(chaveRecorde())) || 0; }

// ---------- Controle do jogo ----------
function iniciarJogo(novoModo) {
  if (novoModo !== undefined) modo = novoModo; // sem argumento = repete o mesmo modo
  carregarRecorde();
  kirby.x = LARGURA / 2;
  kirby.vx = 0;
  itens = [];
  pontos = 0;
  vidas = (modo === DIFICIL) ? 1 : 3;      // no Difícil é uma vida só  tempoNovoItem = 1;
  estado = 'jogando';
  folego = 100;
  semFolego = false;
  inalando = false;
  vento = 0;
  ventoAtual = 0;
  tempoVento = 0;
  bombaNaBoca = null;
  cuspes = [];  
  comendo = 0;
  falhas = 0;
  escudo = 0;
  inimigos = []; tiros = []; tempoNovoInimigo = 12;
  iniciarAudio();
  if (contextoAudio) { passo = 0; proximaNota = contextoAudio.currentTime + 0.1; }   // a música recomeça do início
}

function terminarJogo() {
  estado = 'fim';
  somGameOver();
  if (pontos > recorde) {
    recorde = pontos;
    localStorage.setItem(chaveRecorde(), recorde);
  }
}

// ---------- Música-----------
let contextoAudio, volumeGeral, ruido;
let musicaLigada = true;
let proximaNota = 0;     // hora (no relógio do áudio) da próxima nota
let passo = 0;           // posição na música: de 0 a 31 (4 compassos de 8 notas)
const botaoMusica = document.getElementById('musica');

// Música do Difícil: escala menor harmônica de Lá (o Sol# é o que dá o clima de terror)
const PASSO_TERROR = 0.20;   // segundos por nota: menor = mais rápida
const MELODIA_TERROR = [81,0,76,77, 76,0,72,76,  74,0,76,74, 72,0,71,72,  77,0,72,77, 81,0,79,77,  76,0,80,0, 83,80,76,80]; // 0 = pausa
const BAIXO_TERROR = [33, 33, 29, 28];   // nota do baixo em cada compasso: Lá, Lá, Fá, Mi

// Uma trilha por modo: a posição no array é o número do modo (0 Fácil, 1 Médio, 2 Difícil)
const TRILHAS = [
  { // Fácil: alegre
    duracaoPasso: 0.19, notaLonga: 0.9,          // segundos de cada nota; quanto a nota dura
    ondaMelodia: 'square', volMelodia: 0.25,
    ondaBaixo: 'triangle', volBaixo: 0.5,
    baixo: [33, 29, 36, 31],                     // nota do baixo em cada compasso (Lá, Fá, Dó, Sol)
    saltoBaixo: 12,                              // nas batidas ímpares o baixo sobe uma oitava
    melodia: [76,0,72,76,81,76,72,69, 77,0,72,77,81,77,72,69, 79,0,76,79,84,79,76,72, 79,0,74,79,83,79,74,71], // 0 = pausa
    bateria: (quando, batida) => {
      if (batida % 4 === 0) bumbo(quando, 0.9);
      if (batida === 4) chiado(quando, 0.12, 0.5, 1500);   // caixa
      if (batida % 2) chiado(quando, 0.04, 0.25, 7000);    // chimbal
    }
  },
  { // Médio: tensa, mas calma
    duracaoPasso: 0.17, notaLonga: 2.2,          // notas longas e espaçadas
    ondaMelodia: 'square', volMelodia: 0.16,
    ondaBaixo: 'triangle', volBaixo: 0.55,
    baixo: [38, 34, 31, 33],                     // Ré, Si bemol, Sol, Lá
    saltoBaixo: 0,                               // o baixo repete a mesma nota: pulsa sem parar, e isso cria a pressão
    melodia: [74,0,0,77,0,0,76,74, 70,0,0,74,0,0,77,74, 70,0,0,74,0,0,79,77, 73,0,76,0,81,0,76,73],
    bateria: (quando, batida) => {
      if (batida % 4 === 0) bumbo(quando, 0.6);
      if (batida % 2) chiado(quando, 0.03, 0.12, 8000);
    }
  },
  { // Difícil: terror de fliperama
    duracaoPasso: PASSO_TERROR,
    tocar: (quando, i) => {
      const compasso = Math.floor(i / 8);
      const batida = i % 8;

      // melodia principal
      if (MELODIA_TERROR[i]) nota(quando, MELODIA_TERROR[i], PASSO_TERROR * 1.6, 'square', 0.2);

      // baixo galopante: nas batidas 2 e 6 ele sobe uma oitava
      const salto = (batida === 2 || batida === 6) ? 12 : 0;
      nota(quando, BAIXO_TERROR[compasso] + salto, PASSO_TERROR * 0.9, 'sawtooth', 0.3);

      // bateria: bumbo nas batidas fortes, caixa marcando e rufar no fim
      if (batida % 4 === 0) bumbo(quando, 1);
      if (batida === 2 || batida === 6 || i >= 30) chiado(quando, 0.09, 0.4, 1800);
      else if (batida % 2) chiado(quando, 0.03, 0.15, 8000);   // chimbal

      // toques de terror
      if (i === 24) drone(quando, 28, 1.1, 0.25);          // som grave desafinado no compasso do Mi
      if (i === 29) deslizar(quando, 82, 95, 0.4, 0.07);   // grito agudo antes de recomeçar
    }
  }
];

// enquanto faltarem trilhas dos outros modos, usa a do Fácil
function trilhaAtual() { return TRILHAS[modo] || TRILHAS[0]; }

// número da nota (padrão MIDI) para frequência em Hz
const frequencia = (notaMidi) => 440 * Math.pow(2, (notaMidi - 69) / 12);

function nota(quando, notaMidi, duracao, onda, volume) {
  const osc = contextoAudio.createOscillator();
  const ganho = contextoAudio.createGain();
  osc.type = onda;
  osc.frequency.value = frequencia(notaMidi);
  ganho.gain.setValueAtTime(volume, quando);
  ganho.gain.exponentialRampToValueAtTime(0.0001, quando + duracao);   // o som vai sumindo
  osc.connect(ganho);
  ganho.connect(volumeGeral);
  osc.start(quando);
  osc.stop(quando + duracao + 0.02);
}

// ruído branco filtrado: serve de caixa e chimbal
function chiado(quando, duracao, volume, freqCorte) {
  const fonte = contextoAudio.createBufferSource();
  const filtro = contextoAudio.createBiquadFilter();
  const ganho = contextoAudio.createGain();
  fonte.buffer = ruido;
  filtro.type = 'highpass';
  filtro.frequency.value = freqCorte;
  ganho.gain.setValueAtTime(volume, quando);
  ganho.gain.exponentialRampToValueAtTime(0.0001, quando + duracao);
  fonte.connect(filtro);
  filtro.connect(ganho);
  ganho.connect(volumeGeral);
  fonte.start(quando);
  fonte.stop(quando + duracao);
}

// bumbo: um seno que cai rápido de 150 Hz para 40 Hz
function bumbo(quando, volume) {
  const osc = contextoAudio.createOscillator();
  const ganho = contextoAudio.createGain();
  osc.frequency.setValueAtTime(150, quando);
  osc.frequency.exponentialRampToValueAtTime(40, quando + 0.12);
  ganho.gain.setValueAtTime(volume, quando);
  ganho.gain.exponentialRampToValueAtTime(0.0001, quando + 0.15);
  osc.connect(ganho);
  ganho.connect(volumeGeral);
  osc.start(quando);
  osc.stop(quando + 0.17);
}

// duas ondas levemente desafinadas: o "batimento" entre elas é o que dá o arrepio
function drone(quando, notaMidi, duracao, volume) {
  [0, 1.2].forEach((desafino) => {
    const osc = contextoAudio.createOscillator();
    const ganho = contextoAudio.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = frequencia(notaMidi) + desafino;
    ganho.gain.setValueAtTime(0.0001, quando);
    ganho.gain.linearRampToValueAtTime(volume, quando + duracao * 0.4);   // o som cresce devagar
    ganho.gain.linearRampToValueAtTime(0.0001, quando + duracao);
    osc.connect(ganho);
    ganho.connect(volumeGeral);
    osc.start(quando);
    osc.stop(quando + duracao + 0.02);
  });
}

// nota que desliza de uma altura para outra (o "grito" agudo)
function deslizar(quando, notaInicial, notaFinal, duracao, volume) {
  const osc = contextoAudio.createOscillator();
  const ganho = contextoAudio.createGain();
  osc.type = 'square';
  osc.frequency.setValueAtTime(frequencia(notaInicial), quando);
  osc.frequency.exponentialRampToValueAtTime(frequencia(notaFinal), quando + duracao);
  ganho.gain.setValueAtTime(volume, quando);
  ganho.gain.exponentialRampToValueAtTime(0.0001, quando + duracao);
  osc.connect(ganho);
  ganho.connect(volumeGeral);
  osc.start(quando);
  osc.stop(quando + duracao + 0.02);
}

function tocarPasso(quando, i) {
  const trilha = trilhaAtual();
  if (trilha.tocar) { trilha.tocar(quando, i); return; }   // NOVO: o Difícil toca do jeito dele
  const compasso = Math.floor(i / 8);
  const batida = i % 8;

  if (trilha.melodia[i]) {
    nota(quando, trilha.melodia[i], trilha.duracaoPasso * trilha.notaLonga, trilha.ondaMelodia, trilha.volMelodia);
  }
  const notaBaixo = trilha.baixo[compasso] + (batida % 2 ? trilha.saltoBaixo : 0);
  nota(quando, notaBaixo, trilha.duracaoPasso * 0.8, trilha.ondaBaixo, trilha.volBaixo);
  trilha.bateria(quando, batida);
}

// Roda de 100 em 100 ms e agenda as notas dos próximos 0,3 s (assim o ritmo não falha)
function agendarNotas() {
  if (estado !== 'jogando') {              // música só durante a partida
    proximaNota = contextoAudio.currentTime + 0.1;
    return;
  }
  if (contextoAudio.currentTime > proximaNota) proximaNota = contextoAudio.currentTime + 0.05;
  while (proximaNota < contextoAudio.currentTime + 0.3) {
    tocarPasso(proximaNota, passo);
    proximaNota += trilhaAtual().duracaoPasso;
    passo = (passo + 1) % 32;
  }
}

// precisa ser chamada depois de um clique ou tecla do jogador (regra do navegador)
function iniciarAudio() {
  if (contextoAudio) {
    if (contextoAudio.state === 'suspended') contextoAudio.resume();
    return;
  }
  const ContextoAudio = window.AudioContext || window.webkitAudioContext;
  if (!ContextoAudio) return;
  contextoAudio = new ContextoAudio();
  volumeGeral = contextoAudio.createGain();
  volumeGeral.gain.value = musicaLigada ? 0.12 : 0;      // volume baixo de propósito
  volumeGeral.connect(contextoAudio.destination);

  ruido = contextoAudio.createBuffer(1, contextoAudio.sampleRate, contextoAudio.sampleRate);
  const dados = ruido.getChannelData(0);
  for (let i = 0; i < dados.length; i++) dados[i] = Math.random() * 2 - 1;

  proximaNota = contextoAudio.currentTime + 0.1;
  setInterval(agendarNotas, 100);
}

function alternarMusica() {
  musicaLigada = !musicaLigada;
  if (volumeGeral) volumeGeral.gain.setTargetAtTime(musicaLigada ? 0.12 : 0, contextoAudio.currentTime, 0.02);
  botaoMusica.textContent = musicaLigada ? '🔊 Música: ligada (N)' : '🔇 Música: desligada (N)';
}
botaoMusica.addEventListener('click', () => {
  alternarMusica();
  botaoMusica.blur();   // senão o Espaço (inalar) apertaria o botão
});

// "Nooo" do game over (arquivo nooo.mp3, na mesma pasta do index.html)
const somNo = new Audio('nooo.mp3');

function somGameOver() {
  if (!musicaLigada) return;      // respeita o botão e a tecla N
  somNo.currentTime = 0;
  somNo.play().catch(() => {});   // se o navegador bloquear, o jogo continua normal
}

// ---------- Lógica ----------
function moverKirby(dt) {
  let direcao = 0;
  if (teclas['arrowright'] || teclas['d']) direcao += 1;
  if (teclas['arrowleft'] || teclas['a']) direcao -= 1;

  kirby.vx = direcao * 380;
  kirby.x += kirby.vx * dt;
  kirby.x = Math.max(kirby.raio, Math.min(LARGURA - kirby.raio, kirby.x));
}

function atualizarFolego(dt) {
  inalando = !!teclas[' '] && !semFolego && folego > 0;

  if (inalando) {
    folego -= 35 * dt;                         // inalar gasta energia
    if (folego <= 0) { folego = 0; semFolego = true; }
  } else {
    folego = Math.min(100, folego + 22 * dt);  // descansando, recupera
    if (semFolego && folego > 30) semFolego = false;
  }
}

function atualizarVento(dt) {
  tempoVento -= dt;
  if (tempoVento <= 0) {
    const calmaria = Math.random() < 0.25;            // às vezes não venta
    vento = calmaria ? 0 : (Math.random() * 2 - 1) * (60 + dificuldade() * 0.2);   // antes: * 100
    tempoVento = 4 + Math.random() * 3;
  }
  ventoAtual += (vento - ventoAtual) * Math.min(1, 1.5 * dt); // aproxima aos poucos
}

function levarDano() {
  if (escudo > 0) {                // o escudo aguenta um golpe e some
    escudo = 0;
    return;
  }
  vidas--;
}

function perderComida() {
  if (modo === DIFICIL) {          // NOVO: no Difícil, comida no chão é fim de jogo
    vidas = 0;
    return;
  }
  pontos = Math.max(0, pontos - PENALIDADE_FALHA);  // a pontuação nunca fica negativa
  falhas++;
  if (falhas >= FALHAS_PARA_PERDER_VIDA) {
    falhas = 0;
    levarDano();
  }
}

// Quanto mais pontos, mais difícil (trava em 600 pontos para não ficar impossível)
function dificuldade() {
  return Math.min(pontos, 600);
}

function criarItem() {
  const sorteio = Math.random();
  let tipo = 'comida';
  let emoji = COMIDAS[Math.floor(Math.random() * COMIDAS.length)];

  if (modo === DIFICIL) {
    // no Difícil só existe uma comida por vez na tela; o resto é bomba
    const jaTemComida = itens.some((item) => item.tipo === 'comida');
    if (jaTemComida || sorteio > 0.3) { tipo = 'bomba'; emoji = '💣'; }
  } else if (sorteio > 0.78) {             // 22% das vezes nasce bomba
    tipo = 'bomba'; emoji = '💣';
  } else if (modo === MEDIO && sorteio < CHANCE_ESCUDO) {   // NOVO: 3% de escudo, só no Médio
    tipo = 'escudo'; emoji = '🛡️';
  }

  itens.push({
    x: 30 + Math.random() * (LARGURA - 60),
    y: -30,
    vy: (130 + dificuldade() * 0.5) * (0.8 + Math.random() * 0.5),
    raio: 20,
    tipo: tipo,
    emoji: emoji
  });
} 

function atualizarItens(dt) {
     if (tempoNovoItem <= 0) {
    criarItem();
    tempoNovoItem = (modo === DIFICIL)
      ? Math.max(0.3, 0.6 - dificuldade() * 0.0008)     // Difícil: itens nascem bem mais rápido
      : Math.max(0.35, 1 - dificuldade() * 0.0012);
  }
  tempoNovoItem -= dt;
  if (tempoNovoItem <= 0) {
    criarItem();
    tempoNovoItem = 1;
  }

  for (const item of itens) {
    item.y += item.vy * dt;

    // o vento empurra o item para o lado, sem deixar sair da tela
    item.x = Math.max(item.raio, Math.min(LARGURA - item.raio, item.x + ventoAtual * dt));

    // colisão círculo com círculo: distância entre os centros < soma dos raios
    const distancia = Math.hypot(kirby.x - item.x, kirby.y - item.y) || 1; // "|| 1" evita dividir por zero

    // inalando, os itens perto do Kirby são puxados na direção dele
    // no Difícil as bombas não são puxadas pela inalação
    if (inalando && distancia < 180 && !(modo === DIFICIL && item.tipo === 'bomba')) {
      item.x += (kirby.x - item.x) / distancia * 340 * dt;
      item.y += (kirby.y - item.y) / distancia * 340 * dt;
    }

    if (distancia < kirby.raio + item.raio - 8) {
      item.morto = true;
            if (item.tipo === 'comida') {
        pontos += (modo === DIFICIL) ? 20 : 10;
        comendo = 0.3;
        falhas = 0;
      } else if (item.tipo === 'escudo') {          // NOVO
        escudo = 8;                                 // o escudo dura 8 segundos
      } else if (inalando && !bombaNaBoca && modo !== DIFICIL) {
        bombaNaBoca = { tempo: 3 };
      } else {
        levarDano();
      }
    }

   if (item.y > ALTURA + 30 && !item.morto) {   // passou do chão sem ser pega
      item.morto = true;
      if (item.tipo === 'comida') perderComida();
    }
  }
  itens = itens.filter((item) => !item.morto);

  if (vidas <= 0) terminarJogo();
}

function atualizarInimigos(dt) {
  if (modo === MEDIO) {            // inimigos só existem no Médio
    tempoNovoInimigo -= dt;
    if (tempoNovoInimigo <= 0) {
      const limite = pontos > 300 ? 2 : 1;   // com muitos pontos podem ser 2 ao mesmo tempo
      if (inimigos.length < limite) {
        inimigos.push({ x: LARGURA / 2, y: 140 + Math.random() * 40, fase: Math.random() * 6, tempo: 0, tempoTiro: 1.5, vida: 11 });
      }
      tempoNovoInimigo = 10 + Math.random() * 5;
    }
  }

  for (const inimigo of inimigos) {
    inimigo.tempo += dt;
    inimigo.vida -= dt;            // fica 11 segundos e vai embora
    // vai e volta de um lado ao outro da tela
    inimigo.x = LARGURA / 2 + Math.sin(inimigo.tempo * 0.9 + inimigo.fase) * (LARGURA / 2 - 50);

    inimigo.tempoTiro -= dt;
    if (inimigo.tempoTiro <= 0) {
      tiros.push({ x: inimigo.x, y: inimigo.y + 20, vx: 0, vy: 120 });
      inimigo.tempoTiro = Math.max(1.6, 3 - dificuldade() * 0.002);
    }
    if (inimigo.vida <= 0) inimigo.morto = true;
  }
  inimigos = inimigos.filter((inimigo) => !inimigo.morto);
}

// O tiro segue o Kirby só na horizontal e cai com gravidade; some ao chegar no chão
function atualizarTiros(dt) {
  for (const tiro of tiros) {
    const dx = kirby.x - tiro.x;
    const dy = (kirby.y - 8) - tiro.y;
    const distancia = Math.hypot(dx, dy);

    // vx se aproxima da direção do Kirby (devagar, por isso dá para desviar)
    tiro.vx += (Math.sign(dx) * Math.min(170, Math.abs(dx) * 4) - tiro.vx) * Math.min(1, 2 * dt);
    tiro.vy += 220 * dt;           // gravidade: a queda vai acelerando
    tiro.x += tiro.vx * dt;
    tiro.y += tiro.vy * dt;

    if (distancia < kirby.raio + 4) { tiro.morto = true; levarDano(); }
    if (tiro.y > ALTURA - 20) tiro.morto = true;
  }
  tiros = tiros.filter((tiro) => !tiro.morto);
}

function cuspirBomba() {
  cuspes.push({ x: kirby.x, y: kirby.y - 40, vy: -560 }); // o cuspe sobe rápido
  bombaNaBoca = null;
}

function atualizarBomba(dt) {
  if (!bombaNaBoca) return;
  bombaNaBoca.tempo -= dt;
  if (bombaNaBoca.tempo <= 0) { // não cuspiu a tempo: a bomba explode na boca
    bombaNaBoca = null;
    levarDano();
  }
}

function atualizarCuspes(dt) {
  for (const cuspe of cuspes) {
    cuspe.y += cuspe.vy * dt;

    for (const item of itens) {
      if (item.tipo === 'bomba' && !item.morto && Math.hypot(item.x - cuspe.x, item.y - cuspe.y) < 32) {
        item.morto = true;
        cuspe.morto = true;
        pontos += 15;
      }
    }
    // NOVO: o cuspe também destrói inimigos e tiros
    for (const inimigo of inimigos) {
      if (!inimigo.morto && Math.hypot(inimigo.x - cuspe.x, inimigo.y - cuspe.y) < 36) {
        inimigo.morto = true;
        cuspe.morto = true;
        pontos += 30;
      }
    }
    for (const tiro of tiros) {
      if (!tiro.morto && Math.hypot(tiro.x - cuspe.x, tiro.y - cuspe.y) < 24) {
        tiro.morto = true;
        cuspe.morto = true;
        pontos += 5;
      }
    }
    if (cuspe.y < -20) cuspe.morto = true;
  }
  cuspes = cuspes.filter((cuspe) => !cuspe.morto);
  itens = itens.filter((item) => !item.morto);
  inimigos = inimigos.filter((inimigo) => !inimigo.morto);   // NOVO
  tiros = tiros.filter((tiro) => !tiro.morto);               // NOVO
}

// ---------- Desenho ----------
function desenharItens() {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '38px sans-serif';
  for (const item of itens) ctx.fillText(item.emoji, item.x, item.y);
  for (const cuspe of cuspes) ctx.fillText('⭐', cuspe.x, cuspe.y);
  for (const inimigo of inimigos) {
    ctx.fillText('👾', inimigo.x, inimigo.y + Math.sin(inimigo.tempo * 3) * 6);   // balança de leve
  }
}
//parou aq 
function desenharPlacar() {
  const corTexto = visualInfernal() ? '#ffd9c9' : '#2b2d6e';

  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = corTexto;
  ctx.textAlign = 'left';

  ctx.font = '700 22px sans-serif';
  ctx.fillText('Pontos ' + pontos, 14, 30);
  ctx.font = '600 14px sans-serif';
  ctx.fillText('Recorde ' + recorde, 14, 50);

    // barra de fôlego (fica vermelha quando acaba)
  ctx.fillStyle = visualInfernal() ? 'rgba(255, 255, 255, 0.2)' : 'rgba(43, 45, 110, 0.25)';
  ctx.fillRect(14, 62, 120, 10);
  ctx.fillStyle = semFolego ? '#d8324f' : '#ffd23f';
  ctx.fillRect(14, 62, 120 * folego / 100, 10);

  ctx.font = '600 12px sans-serif';
  ctx.fillStyle = corTexto;
  ctx.fillText(semFolego ? 'sem fôlego!' : 'fôlego', 142, 71);
    // falhas seguidas: quando enche, perde uma vida
  ctx.fillText('falhas ' + '●'.repeat(falhas) + '○'.repeat(FALHAS_PARA_PERDER_VIDA - falhas), 14, 92);

  ctx.textAlign = 'right';
  ctx.font = '700 22px sans-serif';
  ctx.fillText('❤️'.repeat(Math.max(0, vidas)), LARGURA - 14, 30);

    // vento: quanto mais setas, mais forte
  const v = Math.round(ventoAtual);
  const forca = 1 + (Math.abs(v) > 40) + (Math.abs(v) > 80); // cada "true" conta como 1
  ctx.font = '600 14px sans-serif';
  ctx.fillText('vento ' + (Math.abs(v) < 8 ? '·' : (v > 0 ? '→' : '←').repeat(forca)), LARGURA - 14, 56);
  if (escudo > 0) ctx.fillText('🛡️ ' + escudo.toFixed(0) + 's', LARGURA - 14, 76);

    if (bombaNaBoca) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#d8324f';
    ctx.font = '700 16px sans-serif';
    ctx.fillText('Cuspa a bomba (↓/S): ' + bombaNaBoca.tempo.toFixed(1) + 's', LARGURA / 2, 118);
  }
}

// Camada escura por cima do jogo, usada no menu e no game over
function desenharCamada(titulo, linhas) {
  ctx.fillStyle = 'rgba(43, 45, 110, 0.55)';
  ctx.fillRect(0, 0, LARGURA, ALTURA);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#fff';
  ctx.font = '700 44px sans-serif';
  ctx.fillText(titulo, LARGURA / 2, 220);

  ctx.font = '600 18px sans-serif';
  linhas.forEach((linha, i) => ctx.fillText(linha, LARGURA / 2, 270 + i * 28));
}

function desenharTelas() {
  if (estado === 'fim') {
    desenharCamada('Game Over', [
      'Pontos: ' + pontos + '   Recorde: ' + recorde,
      'Enter ou clique: jogar de novo',
      'M: voltar ao início'
    ]);
  }
}

const FONTE_TITULO = '"Arial Black", Impact, sans-serif';

// Fundo quadriculado (estilo arcade). O "deslocamento" faz o xadrez andar na diagonal.
function desenharXadrez(x, y, w, h, cor1, cor2, tamanho, deslocamento) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip(); // só desenha dentro da área
  const colunas = Math.ceil(w / tamanho) + 2;
  const linhas = Math.ceil(h / tamanho) + 2;
  for (let linha = -1; linha < linhas; linha++) {
    for (let coluna = -1; coluna < colunas; coluna++) {
      ctx.fillStyle = (linha + coluna) % 2 === 0 ? cor1 : cor2;
      ctx.fillRect(x + coluna * tamanho + deslocamento, y + linha * tamanho + deslocamento, tamanho, tamanho);
    }
  }
  ctx.restore();
}

// Texto grande com sombra; se não couber na tela, diminui a fonte
function textoComSombra(texto, x, y, tamanho, cor) {
  ctx.font = '900 ' + tamanho + 'px ' + FONTE_TITULO;
  while (ctx.measureText(texto).width > LARGURA - 40 && tamanho > 20) {
    tamanho -= 2;
    ctx.font = '900 ' + tamanho + 'px ' + FONTE_TITULO;
  }
  ctx.fillStyle = '#12143a';
  ctx.fillText(texto, x + 6, y + 6);
  ctx.fillStyle = cor;
  ctx.fillText(texto, x, y);
}

function desenharTitulo() {
  desenharXadrez(0, 0, LARGURA, ALTURA, '#2b2d6e', '#363a85', 40, (tempoAnterior / 40) % 40);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  textoComSombra('KIRBY', LARGURA / 2, 190, 110, '#ffaed0');
  textoComSombra('FOOD DROP', LARGURA / 2, 290, 62, '#ffe27a');

  // botão de play que pulsa de leve
  const b = BOTAO_JOGAR;
  const pulso = 1 + Math.sin(tempoAnterior / 250) * 0.04;
  ctx.save();
  ctx.translate(b.x + b.w / 2, b.y + b.h / 2);
  ctx.scale(pulso, pulso);
  ctx.fillStyle = '#12143a';
  ctx.beginPath();
  ctx.roundRect(-b.w / 2 + 5, -b.h / 2 + 6, b.w, b.h, 16); // sombra
  ctx.fill();
  ctx.fillStyle = '#6fcf6b';
  ctx.beginPath();
  ctx.roundRect(-b.w / 2, -b.h / 2, b.w, b.h, 16);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '900 34px ' + FONTE_TITULO;
  ctx.fillText('▶ JOGAR', 0, 2);
  ctx.restore();

  ctx.fillStyle = '#fff';
  ctx.font = '600 16px sans-serif';
  ctx.fillText('ou aperte Enter', LARGURA / 2, b.y + b.h + 40);
}

// Contorno escuro em volta do texto, para ler bem em qualquer fundo
function textoComContorno(texto, x, y, tamanho) {
  ctx.font = '800 ' + tamanho + 'px sans-serif';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(18, 20, 58, 0.85)';
  ctx.strokeText(texto, x, y);
  ctx.fillStyle = '#fff';
  ctx.fillText(texto, x, y);
}

// Cenário de cada coluna: 0 = paisagem, 1 = cinza, 2 = inferno
function desenharFundoDoModo(i, x) {
  const l = LARGURA_COLUNA;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, 0, l, ALTURA);
  ctx.clip(); // nada vaza para a coluna do lado

  const cores = [['#8fd3ff', '#f4fbff'], ['#6b6b6b', '#a8a8a8'], ['#12000a', '#7a1010']][i];
  const ceu = ctx.createLinearGradient(0, 0, 0, ALTURA);
  ceu.addColorStop(0, cores[0]);
  ceu.addColorStop(1, cores[1]);
  ctx.fillStyle = ceu;
  ctx.fillRect(x, 0, l, ALTURA);

  if (i === 0) { // nuvens e colina verde
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    [[40, 110, 34], [110, 140, 28], [60, 440, 30], [120, 470, 24]].forEach(([cx, cy, r]) => {
      ctx.beginPath();
      ctx.arc(x + cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.fillStyle = '#6fcf6b';
    ctx.beginPath();
    ctx.ellipse(x + 80, ALTURA, 150, 130, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (i === 1) { // chão de concreto
    ctx.fillStyle = '#4a4a4a';
    ctx.fillRect(x, ALTURA - 90, l, 90);
  }
  if (i === 2) { // montanhas pontudas e lava
    ctx.fillStyle = '#2a0508';
    for (let m = 0; m < 3; m++) {
      ctx.beginPath();
      ctx.moveTo(x + m * 70 - 20, ALTURA - 90);
      ctx.lineTo(x + m * 70 + 35, ALTURA - 260);
      ctx.lineTo(x + m * 70 + 90, ALTURA - 90);
      ctx.fill();
    }
    ctx.fillStyle = '#ff4a1c';
    ctx.fillRect(x, ALTURA - 90, l, 90);
  }
  ctx.restore();
}

// Grade fininha por cima do cenário (visual arcade)
function desenharGrade(x) {
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1;
  for (let gx = x; gx <= x + LARGURA_COLUNA; gx += 32) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, ALTURA);
    ctx.stroke();
  }
  for (let gy = 0; gy <= ALTURA; gy += 32) {
    ctx.beginPath();
    ctx.moveTo(x, gy);
    ctx.lineTo(x + LARGURA_COLUNA, gy);
    ctx.stroke();
  }
}

function elipse(x, y, rx, ry, cor) {
  ctx.fillStyle = cor;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

// Kirby só de enfeite na seleção: i = 0 angelical, 1 sério, 2 maligno
function desenharKirbyDoModo(i, x, y) {
  const r = 46;

  if (i === 0) { // asas e auréola
    elipse(x - r * 1.05, y - r * 0.1, r * 0.55, r * 0.35, '#ffffff');
    elipse(x + r * 1.05, y - r * 0.1, r * 0.55, r * 0.35, '#ffffff');
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(x, y - r * 1.2, r * 0.5, r * 0.16, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (i === 2) { // chifres
    ctx.fillStyle = '#c8181f';
    for (const lado of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x + lado * r * 0.35, y - r * 0.85);
      ctx.lineTo(x + lado * r * 0.75, y - r * 0.7);
      ctx.lineTo(x + lado * r * 0.8, y - r * 1.4);
      ctx.fill();
    }
  }

  // pés, mãos, corpo e bochechas
  const corCorpo = ['#ffc6dd', '#ffaed0', '#ffaed0'][i];
  elipse(x - r * 0.55, y + r * 0.85, r * 0.45, r * 0.28, '#d8324f');
  elipse(x + r * 0.55, y + r * 0.85, r * 0.45, r * 0.28, '#d8324f');
  elipse(x - r * 0.95, y + 4, r * 0.3, r * 0.22, '#ff8fb8');
  elipse(x + r * 0.95, y + 4, r * 0.3, r * 0.22, '#ff8fb8');
  elipse(x, y, r, r * 0.95, corCorpo);
  elipse(x - r * 0.55, y + r * 0.2, r * 0.2, r * 0.12, '#ff6f9f');
  elipse(x + r * 0.55, y + r * 0.2, r * 0.2, r * 0.12, '#ff6f9f');

  // olhos (vermelhos no maligno)
  const corOlho = i === 2 ? '#ff2d2d' : '#1b1f4d';
  for (const lado of [-1, 1]) {
    elipse(x + lado * r * 0.3, y - r * 0.3, r * 0.12, r * 0.28, corOlho);
    elipse(x + lado * r * 0.3, y - r * 0.42, r * 0.07, r * 0.1, '#fff');
  }

  ctx.lineCap = 'round';

  // sobrancelhas: quase retas no sério, bem inclinadas no maligno
  if (i === 1 || i === 2) {
    ctx.strokeStyle = '#1b1f4d';
    ctx.lineWidth = 4;
    const yFora = y - r * (i === 2 ? 0.84 : 0.74);
    const yDentro = y - r * (i === 2 ? 0.48 : 0.62);
    for (const lado of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x + lado * r * 0.5, yFora);
      ctx.lineTo(x + lado * r * 0.12, yDentro);
      ctx.stroke();
    }
  }
  
  if (i === 2) { // presas
    ctx.fillStyle = '#fff';
    for (const lado of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x + lado * r * 0.12, y + r * 0.34);
      ctx.lineTo(x + lado * r * 0.22, y + r * 0.34);
      ctx.lineTo(x + lado * r * 0.17, y + r * 0.48);
      ctx.fill();
    }
  }
  ctx.lineCap = 'butt';

  // boca: sorriso, linha reta ou sorriso malvado com presas
  ctx.strokeStyle = '#5a1030';
  ctx.lineWidth = 3;
  ctx.beginPath();
  if (i === 0) {
    ctx.arc(x, y + r * 0.1, r * 0.2, 0.2, Math.PI - 0.2);
  } else if (i === 1) {
    ctx.moveTo(x - r * 0.16, y + r * 0.3);
    ctx.lineTo(x + r * 0.16, y + r * 0.3);
  } else {
    ctx.arc(x, y + r * 0.12, r * 0.28, 0.1, Math.PI - 0.1);
  }
  ctx.stroke(); 
}

function desenharModos() {
  MODOS.forEach((m, i) => {
    const x = i * LARGURA_COLUNA;
    const centro = x + LARGURA_COLUNA / 2;

    desenharFundoDoModo(i, x);
    desenharGrade(x);

    desenharKirbyDoModo(i, centro, 175);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    textoComContorno(m.nome, centro, ALTURA / 2, 30);
    m.desc.forEach((linha, j) => textoComContorno(linha, centro, ALTURA / 2 + 38 + j * 22, 16));
    textoComContorno('tecla ' + (i + 1), centro, ALTURA - 40, 14);

    ctx.strokeStyle = '#12143a'; // moldura de cada retângulo
    ctx.lineWidth = 4;
    ctx.strokeRect(x, 0, LARGURA_COLUNA, ALTURA);
  });
}

function desenharCaveira(x, y, r) {
  ctx.fillStyle = '#c8181f';               // chifres
  for (const lado of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x + lado * r * 0.3, y - r * 1.1);
    ctx.lineTo(x + lado * r * 0.7, y - r * 0.93);
    ctx.lineTo(x + lado * r * 0.85, y - r * 1.6);
    ctx.fill();
  }

  elipse(x, y - r * 0.55, r * 0.98, r * 0.6, '#f2ecdc');   // o crânio
  ctx.strokeStyle = '#bdb394';
  ctx.lineWidth = 3;
  ctx.stroke();                            // contorno do crânio (o caminho da elipse ainda está ativo)

  for (const lado of [-1, 1]) {            // órbitas dos olhos
    elipse(x + lado * r * 0.3, y - r * 0.3, r * 0.19, r * 0.36, '#3b0f1a');
  }
}

function desenharKirby() {
  const { x, y, raio: r } = kirby;

// bolha do escudo em volta do Kirby
  if (escudo > 0) {
    ctx.strokeStyle = 'rgba(120, 200, 255, 0.8)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(x, y, r + 10, 0, Math.PI * 2);
    ctx.stroke();
  }

  // pés, mãos, corpo e bochechas
  elipse(x - r * 0.55, y + r * 0.85, r * 0.45, r * 0.28, '#d8324f');
  elipse(x + r * 0.55, y + r * 0.85, r * 0.45, r * 0.28, '#d8324f');
  elipse(x - r * 0.95, y + 4, r * 0.3, r * 0.22, '#ff8fb8');
  elipse(x + r * 0.95, y + 4, r * 0.3, r * 0.22, '#ff8fb8');
  elipse(x, y, r, r * 0.95, '#ffaed0');
  elipse(x - r * 0.55, y + r * 0.2, r * 0.2, r * 0.12, '#ff6f9f');
  elipse(x + r * 0.55, y + r * 0.2, r * 0.2, r * 0.12, '#ff6f9f');

  if (visualInfernal()) desenharCaveira(x, y, r);

  // olhos
  for (const lado of [-1, 1]) {
    elipse(x + lado * r * 0.3, y - r * 0.3, r * 0.12, r * 0.28, '#1b1f4d');
    elipse(x + lado * r * 0.3, y - r * 0.42, r * 0.07, r * 0.1, '#fff');
  }

  // boca: aberta (inalando ou comendo), com bomba, ou sorrindo
  if (inalando || comendo > 0) {
    elipse(x, y + r * 0.2, r * 0.28, r * 0.34, '#5a1030');
    elipse(x, y + r * 0.34, r * 0.17, r * 0.14, '#ff6b81');
  } else if (bombaNaBoca) {
    elipse(x, y + r * 0.25, r * 0.22, r * 0.22, '#5a1030');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '16px sans-serif';
    ctx.fillText('💣', x, y + r * 0.25);
  } else {
    ctx.strokeStyle = '#5a1030';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y + r * 0.1, r * 0.18, 0.2, Math.PI - 0.2);
    ctx.stroke();
  }
}

function desenharTiros() {
  for (const tiro of tiros) {
    ctx.fillStyle = 'rgba(160, 60, 220, 0.35)';   // brilho
    ctx.beginPath();
    ctx.arc(tiro.x, tiro.y, 16, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#b44cff';                    // bolinha roxa
    ctx.beginPath();
    ctx.arc(tiro.x, tiro.y, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fff';                       // reflexo
    ctx.beginPath();
    ctx.arc(tiro.x - 2, tiro.y - 2, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

// No Difícil, durante a partida e no game over, o visual vira inferno
function visualInfernal() {
  return modo === DIFICIL && (estado === 'jogando' || estado === 'fim');
}

function desenharCenario() {
  const infernal = visualInfernal();

  // céu: azul normal ou preto e vermelho no inferno
  const ceu = ctx.createLinearGradient(0, 0, 0, ALTURA);
  ceu.addColorStop(0, infernal ? '#12000a' : '#8fd3ff');
  ceu.addColorStop(1, infernal ? '#7a1010' : '#e6f6ff');
  ctx.fillStyle = ceu;
  ctx.fillRect(0, 0, LARGURA, ALTURA);

  // chão: grama ou lava
  ctx.fillStyle = infernal ? '#2b0a0a' : '#6fcf6b';
  ctx.fillRect(0, ALTURA - 28, LARGURA, 28);
  ctx.fillStyle = infernal ? '#ff4a1c' : '#58b857';
  ctx.fillRect(0, ALTURA - 28, LARGURA, 6);

  if (infernal) { // vinheta vermelha que pulsa nas bordas
    const brilho = 0.5 + 0.15 * Math.sin(tempoAnterior / 400);
    const vinheta = ctx.createRadialGradient(LARGURA / 2, ALTURA / 2, ALTURA * 0.25, LARGURA / 2, ALTURA / 2, ALTURA * 0.8);
    vinheta.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vinheta.addColorStop(1, 'rgba(90, 0, 0, ' + brilho + ')');
    ctx.fillStyle = vinheta;
    ctx.fillRect(0, 0, LARGURA, ALTURA);
  }
}

function desenhar() {
  document.body.classList.toggle('inferno', visualInfernal());

  if (estado === 'titulo') { desenharTitulo(); return; }
  if (estado === 'modos') { desenharModos(); return; }

  desenharCenario(); 
  desenharItens();
  desenharTiros();
  desenharKirby();
  desenharPlacar();
  desenharTelas(); 
}

// ---------- Loop principal ----------
let tempoAnterior = 0;

function loopPrincipal(agora) {
  const dt = Math.min(0.033, (agora - tempoAnterior) / 1000 || 0);
  tempoAnterior = agora;

  // só atualiza a lógica quando está jogando; nos outros estados o jogo fica parado
    if (estado === 'jogando') {
    moverKirby(dt);
    atualizarFolego(dt);
    comendo = Math.max(0, comendo - dt);
    escudo = Math.max(0, escudo - dt);
    atualizarBomba(dt);
    atualizarVento(dt);
    atualizarInimigos(dt);
    atualizarTiros(dt);
    atualizarItens(dt);
    atualizarCuspes(dt);
  }
  desenhar();
  requestAnimationFrame(loopPrincipal);
}
requestAnimationFrame(loopPrincipal);