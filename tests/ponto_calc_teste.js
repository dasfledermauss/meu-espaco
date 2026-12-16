/* Conferências do motor do Ponto (assets/js/pontocalc.js). Cada valor esperado foi conta feita à mão (ver comentários). */
const assert = require('assert');
const P = require('../assets/js/pontocalc.js');
let n = 0;
const ok = (c, msg) => { n++; assert.ok(c, msg); };
const eq = (a, b, msg) => { n++; assert.deepStrictEqual(a, b, msg); };
const SEG = '2026-12-14', TER = '2026-12-15', DOM = '2026-12-13', NAT = '2026-12-25';
eq([P.dow(SEG), P.dow(DOM), P.dow(NAT)], [1, 0, 5], 'dias da semana');
const base = (extra) => P.config(extra);
const dia = (cfg, iso, m, t) => P.calcDia(cfg, iso, { m, t });

// horas e formatos
eq([P.hm('08:30'), P.hm('24:00'), P.hm('8:5'), P.hm('')], [510, null, null, null], 'hm');
eq([P.duracao('8'), P.duracao('8:30'), P.duracao('-1:15'), P.duracao('0:61'), P.duracao('x')], [480, 510, -75, null, null], 'duracao');
eq([P.duracao('−1:15'), P.duracao('+2:00')], [-75, 120], 'duracao com sinal de menos tipográfico');
eq([P.fmt(495), P.fmt(-75), P.fmt(65, true), P.fmt(0, true)], ['8:15', '−1:15', '+1:05', '0:00'], 'fmt');

// feriados: Sexta-feira Santa 2026 = 3/abr, 2027 = 26/mar; Consciência Negra só a partir de 2024
ok(P.feriadosNacionais(2026)['2026-04-03'] === 'Sexta-feira Santa', 'sexta santa 2026');
ok(P.feriadosNacionais(2027)['2027-03-26'] === 'Sexta-feira Santa', 'sexta santa 2027');
ok(!P.feriadosNacionais(2023)['2023-11-20'] && P.feriadosNacionais(2024)['2024-11-20'], 'consciência negra');
eq(P.lerFeriados('25/01\n9/7/2027; xx; 13/13'), ['25/01', '09/07/2027'], 'lerFeriados ignora o que não é data');
ok(P.nomeFeriado(base({ feriados: ['10/12'] }), '2026-12-10') === 'Feriado local', 'feriado local');

// 1) dia redondo: 4h + 4h, 1h de intervalo
let r = dia(base(), SEG, ['08:00', '12:00', '13:00', '17:00']);
eq([r.trabalhado, r.apurado, r.saldo, r.intervalo.tomado, r.intervalo.exigido, r.intervalo.falta], [480, 480, 0, 60, 60, 0], 'dia redondo');

// 2) tolerância por marcação: 08:03 (+3) e 17:02 (+2): trabalhado 237+242=479; 479+3-2=480
const comHorario = base({ horario: { e: '08:00', s: '17:00' } });
r = dia(comHorario, SEG, ['08:03', '12:00', '13:00', '17:02']);
eq([r.trabalhado, r.apurado, r.saldo, r.tolerancia.aplicada], [479, 480, 0, true], 'tolerância 3+2');
// 3) 6 min de atraso estoura os 5: vale o tempo real (474), desconto de 6
r = dia(comHorario, SEG, ['08:06', '12:00', '13:00', '17:00']);
eq([r.apurado, r.saldo, r.desconto, r.tolerancia.aplicada], [474, -6, 6, false], 'passou de 5 min: tudo conta');
// 4) 5 min antes e 5 depois = 10: ainda tolerado (245+245=490; 490-5-5=480). Com limite diário de 8: não.
r = dia(comHorario, SEG, ['07:55', '12:00', '13:00', '17:05']);
eq([r.trabalhado, r.apurado, r.saldo], [490, 480, 0], 'tolerância 5+5');
r = dia(base({ horario: { e: '08:00', s: '17:00' }, tolDia: 8 }), SEG, ['07:55', '12:00', '13:00', '17:05']);
eq([r.apurado, r.saldo, r.extra50], [490, 10, 10], 'limite diário de 8 min estoura');
// tolerância desligada
r = dia(base({ horario: { e: '08:00', s: '17:00' }, tolMarc: 0 }), SEG, ['08:03', '12:00', '13:00', '17:02']);
eq([r.apurado, r.saldo], [479, -1], 'sem tolerância');
// sem horário contratual: compara o total (±10)
r = dia(base(), SEG, ['08:00', '12:00', '13:00', '17:07']);
eq([r.trabalhado, r.apurado, r.saldo], [487, 480, 0], 'tolerância pelo total (7 min)');
r = dia(base(), SEG, ['08:00', '12:00', '13:00', '17:11']);
eq([r.apurado, r.saldo, r.extra50], [491, 11, 11], 'tolerância pelo total (11 min)');
// tolerância atravessando a meia-noite: 22:03–05:02 (419 min), contrato 22:00–05:00; noturno real 22:03–05:00 = 417; ficta 417/7=59,57→60
r = dia(base({ horario: { e: '22:00', s: '05:00' }, pre: 0 }), SEG, ['22:03', '05:02']);
eq([r.trabalhado, r.noturnoReal, r.ficta, r.apurado, r.saldo], [419, 417, 60, 480, 0], 'virada de dia + tolerância + hora reduzida');

// 5) hora extra em dia útil: 9h trabalhadas
r = dia(base(), SEG, ['08:00', '12:00', '13:00', '18:00']);
eq([r.saldo, r.extra50, r.extra100, r.bancoCredito], [60, 60, 0, 0], 'extra 50%');
// 6) com banco de horas ligado, vira crédito
r = dia(base({ banco: { ativo: true } }), SEG, ['08:00', '12:00', '13:00', '18:00']);
eq([r.extra50, r.bancoCredito], [0, 60], 'extra vai pro banco');
// atraso: sem banco é desconto, com banco é débito
r = dia(base(), SEG, ['08:00', '12:00', '13:00', '16:30']);
eq([r.saldo, r.desconto, r.bancoDebito], [-30, 30, 0], 'saída antecipada: desconto');
r = dia(base({ banco: { ativo: true } }), SEG, ['08:00', '12:00', '13:00', '16:30']);
eq([r.desconto, r.bancoDebito], [0, 30], 'saída antecipada: banco');
// 7) domingo: tudo é extra a 100%
r = dia(base(), DOM, ['08:00', '12:00']);
eq([r.contratadoEf, r.trabalhado, r.extra100, r.intervalo.exigido], [0, 240, 240, 0], 'domingo 4h');
r = dia(base({ banco: { ativo: true, domFer: 'pagar' } }), DOM, ['08:00', '12:00']);
eq([r.extra100, r.bancoCredito], [240, 0], 'domingo pago mesmo com banco');
r = dia(base({ banco: { ativo: true, domFer: 'banco' } }), DOM, ['08:00', '12:00']);
eq([r.extra100, r.bancoCredito], [0, 240], 'domingo no banco (se configurado)');
// feriado (Natal, sexta): com marcas, 8h a 100%; sem marcas, nada é cobrado
r = dia(base(), NAT, ['08:00', '12:00', '13:00', '17:00']);
eq([r.feriado, r.contratadoEf, r.extra100], [true, 0, 480], 'feriado trabalhado');
r = dia(base(), NAT, []);
eq([r.status, r.saldo, r.desconto], ['vazio', 0, 0], 'feriado sem marcas');

// 8) intervalo suprimido: 30 min em vez de 60 (trabalhado 240+300=540)
r = dia(base(), SEG, ['08:00', '12:00', '12:30', '17:30']);
eq([r.trabalhado, r.intervalo.exigido, r.intervalo.tomado, r.intervalo.falta, r.saldo], [540, 60, 30, 30, 60], 'intervalo suprimido');
// 9) 6h exatas: 15 min; 6h01: 1h
r = dia(base(), SEG, ['08:00', '11:00', '11:15', '14:15']);
eq([r.trabalhado, r.intervalo.exigido, r.intervalo.falta], [360, 15, 0], 'exatas 6h = 15 min');
r = dia(base(), SEG, ['08:00', '11:00', '11:15', '14:16']);
eq([r.trabalhado, r.intervalo.exigido, r.intervalo.falta], [361, 60, 45], '6h01 = 1h');
// só entrada e saída: pré-assinalado 1h; com pré = 0 o intervalo fica desconhecido (aviso, sem multa)
r = dia(base(), SEG, ['08:00', '17:00']);
eq([r.trabalhado, r.intervalo.pre, r.saldo], [480, true, 0], 'pré-assinalado');
r = dia(base({ pre: 0 }), SEG, ['08:00', '17:00']);
eq([r.trabalhado, r.intervalo.tomado, r.intervalo.falta, r.avisos.length > 0], [540, null, 0, true], 'sem intervalo marcado');
// intervalo maior que 2h avisa
r = dia(base(), SEG, ['08:00', '10:00', '13:30', '17:30']);
ok(r.avisos.some((a) => /acima de 2h/.test(a)), 'aviso de intervalo > 2h');
// marcação ímpar
r = dia(base(), SEG, ['08:00', '12:00', '13:00']);
eq([r.status, r.saldo], ['incompleto', 0], 'ímpar');

// 10) noturno: 22–02 e 03–06 → noturno real 240+120 = 360; ficta 360/7=51,43→51
const noite = base({ jornada: [0, 420, 420, 420, 420, 420, 0] });
r = dia(noite, SEG, ['22:00', '02:00', '03:00', '06:00']);
eq([r.trabalhado, r.noturnoReal, r.ficta, r.noturno], [420, 360, 51, 411], 'noturno 22–02 e 03–06');
// com prorrogação (Súmula 60): a faixa não fecha às 5h → 03–06 inteiro é noturno: 240+180 = 420
r = dia(base({ jornada: [0, 420, 420, 420, 420, 420, 0], prorroga: true }), SEG, ['22:00', '02:00', '03:00', '06:00']);
eq([r.noturnoReal, r.ficta], [420, 60], 'prorrogação após 5h');
// jornada noturna clássica 22–05 (7h reais = 8h): sem saldo
r = dia(base({ pre: 0 }), SEG, ['22:00', '05:00']);
eq([r.trabalhado, r.noturnoReal, r.ficta, r.apurado, r.saldo], [420, 420, 60, 480, 0], '22h–5h = 8h computadas');
// hora reduzida desligada
r = dia(base({ pre: 0, reduzida: false }), SEG, ['22:00', '05:00']);
eq([r.apurado, r.saldo], [420, -60], 'sem hora reduzida');
// diurno não tem noturno
r = dia(base(), SEG, ['08:00', '12:00', '13:00', '17:00']);
eq([r.noturnoReal, r.ficta], [0, 0], 'diurno');

// 13) falta e folga do banco
r = dia(base(), SEG, [], 'falta');
eq([r.saldo, r.desconto, r.falta, r.bancoDebito], [-480, 480, 480, 0], 'falta');
r = dia(base({ banco: { ativo: true, faltaBanco: true } }), SEG, [], 'falta');
eq([r.desconto, r.bancoDebito], [0, 480], 'falta no banco (se configurado)');
r = dia(base({ banco: { ativo: true } }), SEG, [], 'folgaBanco');
eq([r.saldo, r.bancoDebito], [-480, 480], 'folga do banco');
r = dia(base(), SEG, [], 'abono');
eq([r.saldo, r.desconto, r.conta], [0, 0, true], 'abono');
r = dia(base(), SEG, [], 'ferias');
eq([r.saldo, r.conta], [0, false], 'férias');
r = dia(base(), DOM, [], 'falta');
eq([r.saldo], [0], 'falta em dia de descanso não cobra nada');

// 11) interjornada: sai 23:30 e volta às 08:00 → 8:30 de descanso, faltam 2:30
const c = base();
let p = P.calcPeriodo(c, { [SEG]: { m: ['14:00', '18:00', '19:00', '23:30'] }, [TER]: { m: ['08:00', '12:00', '13:00', '17:00'] } }, SEG, TER);
eq(p.dias[1].interjornada, 150, 'interjornada');
eq(p.tot.interjornada, 150, 'interjornada no total');
// 14h–18h + 19h–23h30 = 8h30; 22h–23h30 são 90 min noturnos → +13 (90/7 = 12,86) → saldo 510+13−480 = 43
eq([p.dias[0].trabalhado, p.dias[0].noturnoReal, p.dias[0].saldo], [510, 90, 43], 'segunda do caso acima');
// semana normal sem aviso
p = P.calcPeriodo(c, { [SEG]: { m: ['08:00', '12:00', '13:00', '17:00'] }, [TER]: { m: ['08:00', '12:00', '13:00', '17:00'] } }, SEG, TER);
eq(p.tot.interjornada, 0, 'sem interjornada');

// totais do período: seg +60, ter −30 (sem banco: extra50 60, desconto 30), sem registro nos outros dias não conta
p = P.calcPeriodo(c, { [SEG]: { m: ['08:00', '12:00', '13:00', '18:00'] }, [TER]: { m: ['08:00', '12:00', '13:00', '16:30'] } }, SEG, '2026-12-18');
eq([p.tot.saldo, p.tot.extra50, p.tot.desconto, p.tot.contratado, p.tot.diasTrabalhados], [30, 60, 30, 960, 2], 'totais');

// 15) períodos de apuração
eq(P.periodoDe('2026-12-16', 0), { ini: '2026-12-01', fim: '2026-12-31' }, 'mês');
eq(P.periodoDe('2026-12-16', 15), { ini: '2026-12-16', fim: '2027-01-15' }, 'fecha dia 15 (depois)');
eq(P.periodoDe('2026-12-10', 15), { ini: '2026-11-16', fim: '2026-12-15' }, 'fecha dia 15 (antes)');
eq(P.periodoDe('2027-01-10', 15), { ini: '2026-12-16', fim: '2027-01-15' }, 'vira o ano');
eq(P.periodoDe('2027-03-20', 5), { ini: '2027-03-06', fim: '2027-04-05' }, 'fecha dia 5');
eq(P.periodoDe('2027-02-20', 28), { ini: '2027-01-29', fim: '2027-02-28' }, 'fecha dia 28 em fevereiro');
eq(P.periodoDe('2027-03-01', 28), { ini: '2027-03-01', fim: '2027-03-28' }, 'dia 1 logo após o fechamento');

// 14) banco de horas: FIFO, dívida e vencimento (prazo 6 meses)
const bc = (extra) => base({ banco: Object.assign({ ativo: true, inicio: '2026-01-05', prazo: 6, saldoIni: 0 }, extra) });
const d2 = { '2026-01-05': { m: ['08:00', '12:00', '13:00', '18:00'] }, '2026-01-06': { m: ['08:00', '12:00', '13:00', '16:30'] } };
let b = P.calcBanco(bc(), d2, '2026-01-31');
eq([b.saldo, b.credito, b.divida, b.vencidas, b.prox], [30, 30, 0, 0, { data: '2026-07-05', min: 30 }], 'banco +60 −30');
b = P.calcBanco(bc(), d2, '2026-07-05');
eq(b.vencidas, 0, 'no último dia ainda vale');
b = P.calcBanco(bc(), d2, '2026-07-06');
eq([b.vencidas, b.prox], [30, null], 'depois do prazo vence');
b = P.calcBanco(bc({ prazo: 12 }), d2, '2026-07-06');
eq(b.vencidas, 0, 'prazo de 12 meses');
// dívida primeiro, crédito depois
const d3 = { '2026-01-05': { m: ['08:00', '12:00', '13:00', '16:30'] }, '2026-01-06': { m: ['08:00', '12:00', '13:00', '18:00'] } };
b = P.calcBanco(bc(), d3, '2026-01-31');
eq([b.saldo, b.divida, b.credito], [30, 0, 30], 'dívida paga com o crédito seguinte');
b = P.calcBanco(bc(), { '2026-01-05': d3['2026-01-05'] }, '2026-01-31');
eq([b.saldo, b.divida], [-30, 30], 'saldo negativo');
// saldo inicial positivo e negativo; consumo do mais antigo
b = P.calcBanco(bc({ saldoIni: 120 }), { '2026-01-05': { m: [], t: 'folgaBanco' } }, '2026-01-31');
eq([b.saldo], [120 - 480], 'folga maior que o saldo deixa dívida');
b = P.calcBanco(bc({ saldoIni: -60 }), {}, '2026-01-31');
eq([b.saldo, b.divida], [-60, 60], 'saldo inicial negativo');
b = P.calcBanco(base(), d2, '2026-01-31');
eq(b, null, 'banco desligado');

// 16) dinheiro: 44h (6 × 7h20) → divisor 220; salário 2200 → hora de 10,00
const cd = base({ jornada: [0, 440, 440, 440, 440, 440, 440], salario: 2200 });
eq([P.semanaMin(cd), P.divisor(cd)], [2640, 220], 'divisor 220');
eq(P.divisor(base({ jornada: [0, 504, 504, 504, 504, 504, 0] })), 210, 'divisor 210 (42h)');
eq(P.divisor(base()), 200, 'divisor 200 (40h)');
const money = P.dinheiro(cd, { extra50: 120, extra100: 60, noturno: 0, noturnoReal: 0, intervaloFalta: 30, desconto: 30 });
eq(money, { valorHora: 10, extras: 50, noturno: 0, intervalo: 7.5, descontos: 5, total: 52.5 }, 'dinheiro');
eq(P.dinheiro(base(), { extra50: 60 }), null, 'sem salário não calcula');
// noturno: 8h computadas (480 min) × 10 × 20% = 16
eq(P.dinheiro(cd, { extra50: 0, extra100: 0, noturno: 480, noturnoReal: 420, intervaloFalta: 0, desconto: 0 }).noturno, 16, 'adicional noturno');

console.log('ponto_calc: ' + n + ' conferências ok');
