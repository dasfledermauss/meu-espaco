/* Tyba — Ponto: motor de cálculo da jornada (CLT). Funções puras, sem tela e sem acesso ao app,
   para poderem ser testadas à mão (tests/ponto_calc_teste.js). Tudo em MINUTOS inteiros.
   Regras usadas (detalhe e fontes em docs/PONTO.md):
   · art. 58 §1º + Súmula 366 TST: variação de até 5 min por marcação (entrada e saída do dia), soma até 10 min/dia, não gera
     hora extra nem desconto; passou de qualquer um dos limites, vale o tempo real todo.
   · art. 71: intervalo mínimo de 15 min (jornada de mais de 4h até 6h) ou 1h (mais de 6h); só o trecho suprimido é pago, com +50%.
   · art. 66: 11h entre uma jornada e a seguinte.   · art. 59: hora extra +50% (dias úteis) e +100% (domingos e feriados).
   · art. 73: noturno 22h–5h, +20% e hora reduzida de 52min30s (cada hora real vale 8/7 de hora).   · art. 59 §§2º,5º: banco de horas.
   Não é assessoria jurídica: convenção ou acordo coletivo da categoria pode mudar tudo isso. */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.PontoCalc = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DIA = 1440, NOITE_INI = 22 * 60, NOITE_FIM = 5 * 60;

  /* ---------- datas (sempre texto AAAA-MM-DD, sem fuso) ---------- */
  const pad = (n) => String(n).padStart(2, '0');
  const isoDe = (a, m, d) => a + '-' + pad(m) + '-' + pad(d);
  const partes = (iso) => String(iso).split('-').map(Number);
  const dow = (iso) => { const [a, m, d] = partes(iso); return new Date(Date.UTC(a, m - 1, d)).getUTCDay(); };
  const somaDias = (iso, n) => { const [a, m, d] = partes(iso); const t = new Date(Date.UTC(a, m - 1, d + n)); return isoDe(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()); };
  const somaMeses = (iso, n) => {
    const [a, m, d] = partes(iso); const t = new Date(Date.UTC(a, m - 1 + n, 1));
    const ult = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
    return isoDe(t.getUTCFullYear(), t.getUTCMonth() + 1, Math.min(d, ult));
  };
  const ultimoDiaDoMes = (a, m) => new Date(Date.UTC(a, m, 0)).getUTCDate();

  /* ---------- horas ---------- */
  /** "08:30" → 510. Inválido → null. */
  function hm(txt) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(txt == null ? '' : txt).trim());
    if (!m) return null; const h = +m[1], mi = +m[2];
    return h > 23 || mi > 59 ? null : h * 60 + mi;
  }
  /** Duração digitada ("8", "8:30", "-1:15", "0:45") → minutos (aceita sinal). Inválido → null. */
  function duracao(txt) {
    const t = String(txt == null ? '' : txt).trim().replace(/\u2212/g, '-');
    const m = /^([+-]?)(\d{1,4})(?::(\d{1,2}))?$/.exec(t); if (!m) return null;
    const min = m[3] == null ? 0 : +m[3]; if (min > 59) return null;
    return (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + min);
  }
  /** 495 → "8:15"; com sinal opcional ("+1:05" / "−0:20"). */
  function fmt(min, sinal) {
    const neg = min < 0, v = Math.abs(Math.round(min));
    const s = Math.floor(v / 60) + ':' + pad(v % 60);
    return neg ? '−' + s : (sinal && v ? '+' + s : s);
  }

  /* ---------- feriados nacionais ---------- */
  function pascoa(a) {
    const b = a % 19, c = Math.floor(a / 100), d = a % 100, e = Math.floor(c / 4), f = c % 4, g = Math.floor((c + 8) / 25),
      h = Math.floor((c - g + 1) / 3), i = (19 * b + c - e - h + 15) % 30, k = Math.floor(d / 4), l = d % 4,
      m = (32 + 2 * f + 2 * k - i - l) % 7, n = Math.floor((b + 11 * i + 22 * m) / 451),
      mes = Math.floor((i + m - 7 * n + 114) / 31), dia = ((i + m - 7 * n + 114) % 31) + 1;
    return isoDe(a, mes, dia);
  }
  /** Feriados nacionais do ano (AAAA-MM-DD → nome). Municipais e estaduais entram em `cfg.feriados`. */
  function feriadosNacionais(a) {
    const f = { [isoDe(a, 1, 1)]: 'Confraternização Universal', [isoDe(a, 4, 21)]: 'Tiradentes', [isoDe(a, 5, 1)]: 'Dia do Trabalho',
      [isoDe(a, 9, 7)]: 'Independência', [isoDe(a, 10, 12)]: 'Nossa Senhora Aparecida', [isoDe(a, 11, 2)]: 'Finados',
      [isoDe(a, 11, 15)]: 'Proclamação da República', [isoDe(a, 12, 25)]: 'Natal' };
    if (a >= 2024) f[isoDe(a, 11, 20)] = 'Consciência Negra';
    f[somaDias(pascoa(a), -2)] = 'Sexta-feira Santa';
    return f;
  }
  /** "25/01" (todo ano) ou "25/01/2027" (só aquele ano) por linha → lista normalizada. */
  function lerFeriados(txt) {
    return String(txt || '').split(/[\n;,]+/).map((s) => s.trim()).filter(Boolean).map((s) => {
      const m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/.exec(s); if (!m) return null;
      const d = +m[1], mes = +m[2]; if (mes < 1 || mes > 12 || d < 1 || d > 31) return null;
      return m[3] ? pad(d) + '/' + pad(mes) + '/' + m[3] : pad(d) + '/' + pad(mes);
    }).filter(Boolean);
  }
  function nomeFeriado(cfg, iso) {
    const [a, m, d] = partes(iso), nac = feriadosNacionais(a)[iso];
    if (nac) return nac;
    const lista = (cfg && cfg.feriados) || [], curto = pad(d) + '/' + pad(m), longo = curto + '/' + a;
    return lista.includes(curto) || lista.includes(longo) ? 'Feriado local' : '';
  }

  /* ---------- configuração ---------- */
  function padrao() {
    return {
      jornada: [0, 480, 480, 480, 480, 480, 0],           // minutos contratados por dia da semana (0 = domingo)
      horario: { e: '', si: '', vi: '', s: '' },            // horário contratual (opcional): permite a tolerância por marcação
      pre: 60,                                              // intervalo pré-assinalado (minutos) quando o dia só tem entrada e saída
      tolMarc: 5, tolDia: 10,                               // art. 58 §1º
      reduzida: true, prorroga: false,                      // hora noturna reduzida; adicional após as 5h (Súmula 60, II)
      fechamento: 0,                                        // 0 = mês fechado; N = o período termina no dia N
      salario: 0, feriados: [],
      banco: { ativo: false, prazo: 6, inicio: '', saldoIni: 0, domFer: 'pagar', faltaBanco: false }
    };
  }
  function config(salva) {
    const p = padrao(), s = salva || {};
    const c = Object.assign(p, s);
    c.jornada = (Array.isArray(s.jornada) && s.jornada.length === 7 ? s.jornada : p.jornada).map((x) => Math.max(0, Math.round(+x || 0)));
    c.horario = Object.assign(padrao().horario, s.horario || {});
    c.banco = Object.assign(padrao().banco, s.banco || {});
    c.feriados = Array.isArray(s.feriados) ? s.feriados : [];
    ['pre', 'tolMarc', 'tolDia', 'fechamento', 'salario'].forEach((k) => { c[k] = Math.max(0, +c[k] || 0); });
    return c;
  }
  const semanaMin = (cfg) => cfg.jornada.reduce((a, b) => a + b, 0);
  /** Divisor mensal: horas da semana × 5 (44h → 220, 42h → 210, 40h → 200). */
  const divisor = (cfg) => (semanaMin(cfg) / 60) * 5;

  /* ---------- um dia ---------- */
  const TIPOS = { '': 'Dia normal', falta: 'Falta', abono: 'Abonado (atestado, folga paga)', folgaBanco: 'Folga do banco de horas', ferias: 'Férias' };

  /** Marcações "HH:MM" → minutos corridos desde 0h do dia (passa de 1440 quando vira a meia-noite). */
  function marcasAbs(lista) {
    const out = []; let base = 0;
    for (const t of lista || []) {
      const v = hm(t); if (v == null) continue;
      let x = v + base; if (out.length) { while (x < out[out.length - 1]) { x += DIA; base += DIA; } }
      out.push(x);
    }
    return out;
  }
  /** Minutos de [a,b) dentro da faixa noturna. `aberto` (prorrogação): a faixa em que a jornada começou não termina às 5h. */
  function noturnoEm(a, b, abertoDesde) {
    if (b <= a) return 0; let t = 0;
    for (let k = -1; k <= Math.ceil(b / DIA); k++) {
      const ini = k * DIA + NOITE_INI;
      const fim = abertoDesde === k ? Infinity : k * DIA + DIA + NOITE_FIM;
      t += Math.max(0, Math.min(b, fim) - Math.max(a, ini));
    }
    return t;
  }

  function calcDia(cfgBruta, iso, dia) {
    const cfg = config(cfgBruta), d = dia || {}, tipo = d.t || '';
    const w = dow(iso), nomeFer = nomeFeriado(cfg, iso), feriado = !!nomeFer, domFer = w === 0 || feriado;
    const contratado = cfg.jornada[w] || 0;
    const contratadoEf = feriado ? 0 : contratado;           // feriado: o dia não é cobrado, mas o que se trabalha vale em dobro
    const marcas = marcasAbs(d.m);
    const r = {
      iso, dow: w, feriado, nomeFeriado: nomeFer, domFer, tipo, contratado, contratadoEf, marcas, n: marcas.length,
      status: 'vazio', trabalhado: 0, apurado: 0, tolerancia: null, noturnoReal: 0, ficta: 0, noturno: 0,
      intervalo: { tomado: null, exigido: 0, falta: 0, pre: false }, saldo: 0, conta: false,
      extra50: 0, extra100: 0, bancoCredito: 0, bancoDebito: 0, desconto: 0, falta: 0, primeira: marcas[0], ultima: marcas[marcas.length - 1], avisos: []
    };
    if (tipo === 'ferias') { r.status = 'tipo'; return r; }
    if (tipo === 'abono') { r.status = 'tipo'; r.conta = true; return r; }
    if (tipo === 'falta' || tipo === 'folgaBanco') {
      r.status = 'tipo'; r.conta = true; r.saldo = contratadoEf ? -contratadoEf : 0;
      if (contratadoEf) {
        if (tipo === 'folgaBanco') { if (cfg.banco.ativo) r.bancoDebito = contratadoEf; else r.desconto = contratadoEf; }
        else if (cfg.banco.ativo && cfg.banco.faltaBanco) r.bancoDebito = contratadoEf; else { r.desconto = contratadoEf; r.falta = contratadoEf; }
      }
      return r;
    }
    if (!r.n) return r;
    if (r.n % 2) { r.status = 'incompleto'; r.avisos.push('Falta uma marcação (número ímpar de horários).'); return r; }

    /* trabalhado e intervalo */
    const seg = []; for (let i = 0; i < r.n; i += 2) seg.push([marcas[i], marcas[i + 1]]);
    const gaps = []; for (let i = 1; i < seg.length; i++) gaps.push(seg[i][0] - seg[i - 1][1]);
    let trabalhado = seg.reduce((s, [a, b]) => s + (b - a), 0), tomado = null, segNoite = seg;
    if (seg.length === 1) {
      const span = trabalhado;
      if (cfg.pre > 0 && span > 240) {                       // pré-assinalação do intervalo (Portaria MTP 671/2021)
        const ped = Math.min(cfg.pre, span), meio = marcas[0] + span / 2;
        segNoite = [[marcas[0], meio - ped / 2], [meio + ped / 2, marcas[1]]];
        trabalhado = span - ped; tomado = ped; r.intervalo.pre = true;
      }
    } else tomado = gaps.reduce((a, b) => a + b, 0);
    r.trabalhado = trabalhado;
    const exigido = trabalhado > 360 ? 60 : trabalhado > 240 ? 15 : 0;
    r.intervalo.exigido = exigido; r.intervalo.tomado = tomado;
    if (tomado != null && tomado < exigido) r.intervalo.falta = exigido - tomado;
    if (tomado == null && exigido) r.avisos.push('Sem horário de intervalo: marque a saída e a volta (ou configure o intervalo pré-assinalado).');
    if (tomado != null && gaps.some((g) => g > 120)) r.avisos.push('Intervalo acima de 2h (o limite legal, salvo acordo, é 2h).');
    if (r.intervalo.falta) r.avisos.push('Intervalo de ' + fmt(tomado) + ' (o mínimo é ' + fmt(exigido) + '): ' + fmt(r.intervalo.falta) + ' suprimidos, pagos com +50%.');

    /* tolerância (art. 58 §1º) */
    let apurado = trabalhado;
    const cont = contratadoEf;
    if (cont > 0 && cfg.tolMarc > 0) {
      const e = hm(cfg.horario.e), s = hm(cfg.horario.s), norm = (x) => ((x + 720) % DIA + DIA) % DIA - 720;
      if (e != null && s != null) {
        const de = norm(marcas[0] - e), ds = norm(marcas[r.n - 1] - s);
        const ok = Math.abs(de) <= cfg.tolMarc && Math.abs(ds) <= cfg.tolMarc && Math.abs(de) + Math.abs(ds) <= cfg.tolDia;
        r.tolerancia = { modo: 'marcacao', aplicada: ok && (de !== 0 || ds !== 0), entrada: de, saida: ds, ok };
        if (ok) apurado = trabalhado + de - ds;
      } else {
        const dif = trabalhado - cont;
        r.tolerancia = { modo: 'total', aplicada: dif !== 0 && Math.abs(dif) <= cfg.tolDia, dif, ok: Math.abs(dif) <= cfg.tolDia };
        if (r.tolerancia.aplicada) apurado = cont;
      }
    }

    /* noturno */
    let aberto = null;
    if (cfg.prorroga) { for (let k = -1; k <= 1; k++) { const a = k * DIA + NOITE_INI; if (marcas[0] >= a && marcas[0] < k * DIA + DIA + NOITE_FIM) { aberto = k; break; } } }
    r.noturnoReal = segNoite.reduce((s, [a, b]) => s + noturnoEm(a, b, aberto), 0);
    r.ficta = cfg.reduzida ? Math.round(r.noturnoReal / 7) : 0;
    r.noturno = r.noturnoReal + r.ficta;
    r.apurado = apurado + r.ficta;

    /* saldo do dia */
    r.status = 'ok'; r.conta = true;
    r.saldo = r.apurado - cont;
    if (trabalhado > 600) r.avisos.push('Mais de 10h trabalhadas no dia (limite de 8h + 2h extras).');
    if (r.saldo > 0) {
      const pct100 = domFer, noBanco = cfg.banco.ativo && !(domFer && cfg.banco.domFer === 'pagar');
      if (noBanco) r.bancoCredito = r.saldo; else if (pct100) r.extra100 = r.saldo; else r.extra50 = r.saldo;
      if (r.saldo > 120 && !domFer && cont > 0) r.avisos.push('Mais de 2h extras no dia (limite do art. 59).');
      if (pct100 && cont === 0 && !feriado && w === 0) r.avisos.push('Domingo trabalhado: pago em dobro se não houver folga compensatória na semana.');
      if (pct100 && feriado) r.avisos.push('Feriado trabalhado (' + nomeFer + '): pago em dobro se não houver folga compensatória.');
    } else if (r.saldo < 0) {
      if (cfg.banco.ativo) r.bancoDebito = -r.saldo; else r.desconto = -r.saldo;
    }
    return r;
  }

  /* ---------- um período ---------- */
  function calcPeriodo(cfgBruta, dias, ini, fim) {
    const cfg = config(cfgBruta), lista = []; let ant = null, antIso = somaDias(ini, -1);
    ant = calcDia(cfg, antIso, (dias || {})[antIso]);
    const tot = { trabalhado: 0, apurado: 0, contratado: 0, saldo: 0, extra50: 0, extra100: 0, bancoCredito: 0, bancoDebito: 0, desconto: 0,
      faltas: 0, falta: 0, noturnoReal: 0, noturno: 0, intervaloFalta: 0, diasTrabalhados: 0, interjornada: 0, tolerados: 0 };
    for (let iso = ini; iso <= fim; iso = somaDias(iso, 1)) {
      const r = calcDia(cfg, iso, (dias || {})[iso]);
      /* interjornada: 11h entre a última saída de ontem e a primeira entrada de hoje */
      if (r.status === 'ok' && ant && ant.status === 'ok') {
        const gap = DIA + r.primeira - ant.ultima;
        if (gap < 660) { r.interjornada = 660 - gap; r.avisos.push('Descanso de ' + fmt(gap) + ' entre jornadas (o mínimo é 11:00): ' + fmt(660 - gap) + ' a menos.'); tot.interjornada += 660 - gap; }
      }
      if (r.conta) {
        tot.contratado += r.contratadoEf; tot.saldo += r.saldo;
        if (r.tipo === 'falta') tot.faltas += 1;
      }
      if (r.status === 'ok') { tot.trabalhado += r.trabalhado; tot.apurado += r.apurado; tot.diasTrabalhados += 1; if (r.tolerancia && r.tolerancia.aplicada) tot.tolerados += 1; }
      ['extra50', 'extra100', 'bancoCredito', 'bancoDebito', 'desconto', 'falta', 'noturnoReal', 'noturno'].forEach((k) => { tot[k] += r[k]; });
      tot.intervaloFalta += r.intervalo.falta;
      lista.push(r); ant = r;
    }
    return { dias: lista, tot };
  }

  /** Período de apuração que contém `iso`. fechamento 0 = mês; N = termina no dia N (e começa no dia N+1 do mês anterior). */
  function periodoDe(iso, fechamento) {
    const [a, m, d] = partes(iso), f = Math.min(28, Math.max(0, Math.round(+fechamento || 0)));
    if (!f) return { ini: isoDe(a, m, 1), fim: isoDe(a, m, ultimoDiaDoMes(a, m)) };
    const fimMes = d <= f ? [a, m] : (m === 12 ? [a + 1, 1] : [a, m + 1]);
    const ant = fimMes[1] === 1 ? [fimMes[0] - 1, 12] : [fimMes[0], fimMes[1] - 1];
    return { ini: somaDias(isoDe(ant[0], ant[1], f), 1), fim: isoDe(fimMes[0], fimMes[1], f) };
  }

  /* ---------- banco de horas ---------- */
  function calcBanco(cfgBruta, dias, ate) {
    const cfg = config(cfgBruta), b = cfg.banco;
    if (!b.ativo || !b.inicio || ate < b.inicio) return null;
    const lotes = []; let divida = 0;
    if (b.saldoIni > 0) lotes.push({ data: b.inicio, min: b.saldoIni }); else if (b.saldoIni < 0) divida = -b.saldoIni;
    let guard = 0;
    for (let iso = b.inicio; iso <= ate && guard++ < 2000; iso = somaDias(iso, 1)) {
      const r = calcDia(cfg, iso, (dias || {})[iso]);
      if (r.bancoCredito > 0) { let c = r.bancoCredito; const q = Math.min(c, divida); divida -= q; c -= q; if (c > 0) lotes.push({ data: iso, min: c }); }
      if (r.bancoDebito > 0) {
        let x = r.bancoDebito;
        while (x > 0 && lotes.length) { const l = lotes[0], q = Math.min(l.min, x); l.min -= q; x -= q; if (l.min === 0) lotes.shift(); }
        divida += x;
      }
    }
    const credito = lotes.reduce((s, l) => s + l.min, 0);
    const prazo = b.prazo === 12 ? 12 : 6;
    const venc = (l) => somaMeses(l.data, prazo);
    const vencidas = lotes.filter((l) => venc(l) < ate).reduce((s, l) => s + l.min, 0);
    const vivos = lotes.filter((l) => venc(l) >= ate);
    const prox = vivos.length ? { data: venc(vivos[0]), min: vivos[0].min } : null;
    return { saldo: credito - divida, credito, divida, vencidas, prox, prazo };
  }

  /* ---------- dinheiro (estimativa) ---------- */
  function dinheiro(cfgBruta, tot) {
    const cfg = config(cfgBruta), dv = divisor(cfg);
    if (!(cfg.salario > 0) || !(dv > 0)) return null;
    const vh = cfg.salario / dv, h = (m) => m / 60;
    const r2 = (x) => Math.round(x * 100) / 100;
    const extras = h(tot.extra50) * vh * 1.5 + h(tot.extra100) * vh * 2;
    const noturno = h(cfg.reduzida ? tot.noturno : tot.noturnoReal) * vh * 0.2;
    const intervalo = h(tot.intervaloFalta) * vh * 1.5;
    const descontos = h(tot.desconto) * vh;
    return { valorHora: r2(vh), extras: r2(extras), noturno: r2(noturno), intervalo: r2(intervalo), descontos: r2(descontos), total: r2(extras + noturno + intervalo - descontos) };
  }

  return { hm, duracao, fmt, pad, isoDe, dow, somaDias, somaMeses, pascoa, feriadosNacionais, lerFeriados, nomeFeriado, padrao, config, semanaMin, divisor,
    TIPOS, marcasAbs, calcDia, calcPeriodo, periodoDe, calcBanco, dinheiro };
});
