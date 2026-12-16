/* Tyba — Ponto: calculadora de jornada pensada na CLT. Você lança os horários do dia (ou toca em “Registrar agora”) e o Tyba
   mostra quanto contou, o saldo, as horas extras, o noturno, o banco de horas e os avisos de intervalo e descanso.
   A conta fica em `pontocalc.js` (funções puras, testadas). Aqui só mora a tela. Os dados ficam no seu perfil
   (`S.perfil.ponto = { config, dias: { 'AAAA-MM-DD': { m: ['08:00', …], t: '', o: '' } } }`) e sincronizam com a conta.
   Módulo separado do app.js: recebe do app o que precisa por `ctx`. */
window.TybaPonto = function (ctx) {
  'use strict';
  const { UI, main } = ctx;
  const S = new Proxy({}, { get: (_, k) => ctx.S()[k], set: (_, k, v) => { ctx.S()[k] = v; return true; } });
  const esc = (...a) => ctx.esc(...a), ic = (...a) => ctx.ic(...a), btn = (...a) => ctx.btn(...a), btnIco = (...a) => ctx.btnIco(...a), toast = (...a) => ctx.toast(...a);
  const salvar = (...a) => ctx.salvar(...a), render = () => ctx.render();
  const P = window.PontoCalc, fmt = P.fmt;

  const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const SEMANA_LONGA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const ROTULOS = ['Entrada', 'Saída p/ intervalo', 'Volta do intervalo', 'Saída', 'Entrada 2', 'Saída 2'];
  const PRESETS = [
    { id: '40', nome: 'Seg–Sex · 8h (40h)', j: [0, 480, 480, 480, 480, 480, 0] },
    { id: '42', nome: 'Seg–Sex · 8h24 (42h)', j: [0, 504, 504, 504, 504, 504, 0] },
    { id: '44', nome: 'Seg–Sex · 8h48 (44h)', j: [0, 528, 528, 528, 528, 528, 0] },
    { id: '44s', nome: 'Seg–Sáb · 7h20 (44h)', j: [0, 440, 440, 440, 440, 440, 440] },
    { id: '36', nome: 'Seg–Sáb · 6h (36h)', j: [0, 360, 360, 360, 360, 360, 360] },
    { id: '30', nome: 'Seg–Sex · 6h (30h)', j: [0, 360, 360, 360, 360, 360, 0] }
  ];

  /* ---------- dados ---------- */
  const dados = () => { const p = S.perfil; if (!p.ponto) p.ponto = { config: {}, dias: {} }; if (!p.ponto.dias) p.ponto.dias = {}; if (!p.ponto.config) p.ponto.config = {}; return p.ponto; };
  const cfg = () => P.config(dados().config);
  const dias = () => dados().dias;
  const est = () => (UI.ponto = UI.ponto || { ref: '', edit: '', cfg: false, avisos: false });
  const hoje = () => { const d = new Date(); return P.isoDe(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
  const agoraHM = () => { const d = new Date(); return P.pad(d.getHours()) + ':' + P.pad(d.getMinutes()); };
  const rotulo = (n) => ROTULOS[n] || (n % 2 ? 'Saída ' + (n / 2 + 0.5) : 'Entrada ' + (n / 2 + 1));
  const dataCurta = (iso) => iso.slice(8) + '/' + iso.slice(5, 7);
  const dataLonga = (iso) => dataCurta(iso) + '/' + iso.slice(0, 4);
  const mudou = () => { if (salvar()) { UI.pularColheita = true; render(); return true; } return false; };

  /* ---------- ações ---------- */
  function agora() {
    const iso = hoje(), d = dias()[iso] || (dias()[iso] = { m: [] });
    if ((d.t || '') && d.t !== '') return toast('Hoje está marcado como “' + P.TIPOS[d.t] + '”. Mude o tipo do dia para registrar horários.');
    d.m = (d.m || []).concat([agoraHM()]);
    if (mudou()) toast(rotulo(d.m.length - 1) + ' registrada às ' + d.m[d.m.length - 1] + '.', 'clock');
  }
  function editar(iso) { const e = est(); e.edit = iso || ''; e.cfg = false; UI.pularColheita = true; render(); if (iso) setTimeout(() => { const el = main.querySelector('.pt-editor'); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, 30); }
  function fechar() { est().edit = ''; est().cfg = false; UI.pularColheita = true; render(); }
  function alternarConfig() { const e = est(); e.cfg = !e.cfg; e.edit = ''; UI.pularColheita = true; render(); }
  function navegar(dir) {
    const e = est(), per = P.periodoDe(e.ref || hoje(), cfg().fechamento);
    e.ref = dir < 0 ? P.somaDias(per.ini, -1) : dir > 0 ? P.somaDias(per.fim, 1) : hoje();
    e.edit = ''; UI.pularColheita = true; render();
  }
  function alternarAvisos() { est().avisos = !est().avisos; UI.pularColheita = true; render(); }
  function limparDia(iso) { delete dias()[iso]; est().edit = ''; if (mudou()) toast('Dia ' + dataCurta(iso) + ' limpo.'); }
  function salvarDia(d, iso) {
    if (!iso) return;
    const m = [];
    for (let i = 0; i < 6; i++) {
      const v = String(d['m' + i] || '').trim(); if (!v) continue;
      if (P.hm(v) == null) return toast('Horário inválido: ' + v);
      m.push(v);
    }
    const t = P.TIPOS[d.t] != null ? d.t : '', o = String(d.o || '').trim().slice(0, 200);
    if (!m.length && !t && !o) delete dias()[iso]; else dias()[iso] = { m: t && t !== '' ? [] : m, t, o };
    est().edit = '';
    if (mudou()) toast('Dia ' + dataCurta(iso) + ' guardado.', 'check-circle-solid');
  }
  function aplicarPreset(id) {
    const p = PRESETS.find((x) => x.id === id); if (!p) return;
    dados().config = Object.assign({}, dados().config, { jornada: p.j.slice() });
    mudou();
  }
  function salvarConfig(d) {
    const j = [];
    for (let i = 0; i < 7; i++) {
      const v = P.duracao(d['jd' + i] === '' ? '0' : d['jd' + i]);
      if (v == null || v < 0 || v > 16 * 60) return toast('Jornada de ' + SEMANA_LONGA[i].toLowerCase() + ' inválida. Use o formato 8:00.');
      j.push(v);
    }
    const he = String(d.he || '').trim(), hs = String(d.hs || '').trim();
    if ((he && P.hm(he) == null) || (hs && P.hm(hs) == null)) return toast('Horário contratual inválido.');
    if ((he && !hs) || (!he && hs)) return toast('Preencha a entrada e a saída contratuais (ou deixe as duas vazias).');
    const ini = String(d.bancoInicio || '').trim();
    let saldoIni = P.duracao(d.bancoSaldoIni === '' || d.bancoSaldoIni == null ? '0' : d.bancoSaldoIni);
    if (saldoIni == null) return toast('Saldo inicial do banco inválido. Use 2:30 ou -1:15.');
    if (d.bancoAtivo && !/^\d{4}-\d{2}-\d{2}$/.test(ini)) return toast('Informe a data em que o banco de horas começou a contar.');
    const num = (v, max) => Math.min(max, Math.max(0, Math.round(+String(v).replace(',', '.') || 0)));
    const nova = {
      jornada: j, horario: { e: he, si: '', vi: '', s: hs }, pre: num(d.pre, 240), tolMarc: num(d.tolMarc, 5), tolDia: num(d.tolDia, 10),
      reduzida: !!d.reduzida, prorroga: !!d.prorroga, fechamento: num(d.fechamento, 28),
      salario: Math.max(0, +(/,/.test(String(d.salario || '')) ? String(d.salario).replace(/\./g, '').replace(',', '.') : String(d.salario || '0')) || 0),
      feriados: P.lerFeriados(d.feriados),
      banco: { ativo: !!d.bancoAtivo, prazo: +d.bancoPrazo === 12 ? 12 : 6, inicio: ini, saldoIni, domFer: d.bancoDomFer === 'banco' ? 'banco' : 'pagar', faltaBanco: !!d.bancoFaltaBanco }
    };
    dados().config = nova; dados().iniciado = true; est().cfg = false;
    if (mudou()) toast('Configuração do ponto guardada.', 'check-circle-solid');
  }

  /* ---------- leituras do dia de hoje ---------- */
  function andamentoHoje(c) {
    const iso = hoje(), d = dias()[iso] || {}, m = P.marcasAbs(d.m), w = P.dow(iso), fer = P.nomeFeriado(c, iso);
    const cont = fer ? 0 : c.jornada[w] || 0, out = { trabalhado: 0, aberto: m.length % 2 === 1, previsto: '', cont };
    let nowMin = P.hm(agoraHM()); if (m.length && nowMin < m[m.length - 1]) nowMin += 1440;
    for (let i = 0; i + 1 < m.length; i += 2) out.trabalhado += m[i + 1] - m[i];
    if (out.aberto) out.trabalhado += Math.max(0, nowMin - m[m.length - 1]);
    const exigido = cont > 360 ? 60 : cont > 240 ? 15 : 0, fora = (x) => P.pad(Math.floor((x % 1440) / 60)) + ':' + P.pad(x % 60);
    if (cont > 0 && m.length === 1) out.previsto = fora(m[0] + cont + (c.pre > 0 && cont > 240 ? Math.min(c.pre, 240) : exigido));
    else if (cont > 0 && m.length === 3) { const falta = cont - (m[1] - m[0]); if (falta > 0) out.previsto = fora(m[2] + falta); }
    return out;
  }
  function semanaAtual(c) {
    const iso = hoje(), w = P.dow(iso), seg = P.somaDias(iso, -((w + 6) % 7)); let t = 0;
    for (let i = 0; i < 7; i++) { const r = P.calcDia(c, P.somaDias(seg, i), dias()[P.somaDias(seg, i)]); if (r.status === 'ok') t += r.apurado; }
    return t;
  }

  /* ---------- tela ---------- */
  function memoria(r) {
    if (r.tipo === 'ferias') return [['Férias', 'o dia não entra na conta']];
    if (r.tipo === 'abono') return [['Abonado', 'conta como trabalhado, saldo zero']];
    if (r.tipo === 'falta' || r.tipo === 'folgaBanco') return [[r.tipo === 'falta' ? 'Falta' : 'Folga do banco', r.contratadoEf ? fmt(-r.contratadoEf) + ' no saldo' : 'dia sem jornada, nada a cobrar']];
    if (r.status === 'vazio') return [['Sem horários', 'lance as marcações do dia']];
    if (r.status === 'incompleto') return [['Marcações', 'falta um horário (número ímpar)']];
    const L = [['Trabalhado', fmt(r.trabalhado)]];
    if (r.intervalo.tomado != null) L.push(['Intervalo', fmt(r.intervalo.tomado) + (r.intervalo.pre ? ' (pré-assinalado)' : '') + ' · mínimo ' + fmt(r.intervalo.exigido)]);
    const t = r.tolerancia;
    if (t && t.modo === 'marcacao') L.push(['Tolerância', t.aplicada ? 'entrada ' + (t.entrada > 0 ? '+' : '') + t.entrada + ' min, saída ' + (t.saida > 0 ? '+' : '') + t.saida + ' min: não contam' : t.ok ? 'sem variação' : 'fora do limite: vale o tempo real']);
    if (t && t.modo === 'total') L.push(['Tolerância', t.aplicada ? 'diferença de ' + Math.abs(t.dif) + ' min não conta' : t.ok ? 'sem variação' : 'fora do limite: vale o tempo real']);
    if (r.ficta) L.push(['Hora noturna reduzida', '+' + fmt(r.ficta) + ' (' + fmt(r.noturnoReal) + ' em horário noturno)']);
    L.push(['Contado no dia', fmt(r.apurado)], ['Jornada do dia', r.feriado ? 'feriado: ' + r.nomeFeriado : fmt(r.contratadoEf)], ['Saldo', fmt(r.saldo, true)]);
    if (r.extra50) L.push(['Hora extra 50%', fmt(r.extra50)]);
    if (r.extra100) L.push(['Hora extra 100%', fmt(r.extra100)]);
    if (r.bancoCredito) L.push(['Vai pro banco', '+' + fmt(r.bancoCredito)]);
    if (r.bancoDebito) L.push(['Sai do banco', '−' + fmt(r.bancoDebito)]);
    if (r.desconto) L.push(['A descontar', fmt(r.desconto)]);
    return L;
  }
  const chipSaldo = (r) => {
    if (r.status === 'incompleto') return '<span class="pt-chip pt-aviso">incompleto</span>';
    if (!r.conta) return r.tipo === 'ferias' ? '<span class="pt-chip">férias</span>' : '<span class="pt-chip pt-mudo">—</span>';
    if (r.saldo === 0) return '<span class="pt-chip pt-zero">0:00</span>';
    return `<span class="pt-chip ${r.saldo > 0 ? 'pt-pos' : 'pt-neg'}">${fmt(r.saldo, true)}</span>`;
  };
  function linhaHTML(r, d, hojeIso) {
    const marcas = (d && d.m && d.m.length) ? d.m.join(' · ') : '';
    const rot = r.tipo ? P.TIPOS[r.tipo] : '', vazia = r.status === 'vazio' && !r.tipo;
    const tags = [r.feriado ? esc(r.nomeFeriado) : r.dow === 0 ? 'Domingo' : '', rot ? esc(rot) : '', r.tolerancia && r.tolerancia.aplicada ? 'tolerância' : '', r.noturnoReal ? 'noturno' : ''].filter(Boolean);
    return `<li><button type="button" class="pt-dia ${r.iso === hojeIso ? 'hoje' : ''} ${r.iso > hojeIso ? 'futuro' : ''} ${r.contratadoEf === 0 && !r.n ? 'folga' : ''} ${vazia ? 'vazia' : ''}" data-act="ponto-editar" data-d="${r.iso}" aria-label="Editar ${esc(dataLonga(r.iso))}">
      <span class="pt-data"><b>${dataCurta(r.iso)}</b><em>${SEMANA[r.dow]}</em></span>
      <span class="pt-meio"><span class="pt-marcas">${marcas ? esc(marcas) : ''}</span>${tags.length ? `<span class="pt-tags">${tags.join(' · ')}</span>` : ''}</span>
      <span class="pt-fim">${vazia ? '' : r.status === 'ok' ? `<span class="pt-contado">${fmt(r.apurado)}</span>` : ''}${vazia ? '' : chipSaldo(r)}${r.avisos.length ? `<span class="pt-alerta" title="${esc(r.avisos.join(' '))}">${ic('priority-high')}</span>` : ''}</span></button></li>`;
  }
  function editorHTML(iso, c) {
    const d = dias()[iso] || {}, m = d.m || [], campos = Math.min(6, Math.max(4, m.length + (m.length % 2 ? 1 : 2))), r = P.calcDia(c, iso, d);
    const rows = memoria(r).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
    return `<section class="cartao pt-editor" aria-label="Editar ${esc(dataLonga(iso))}">
      <form data-form="ponto-dia" data-d="${iso}">
        <header class="pt-cab"><h2>${SEMANA_LONGA[r.dow]}, ${esc(dataLonga(iso))}${r.feriado ? ` <em class="pt-fer">${esc(r.nomeFeriado)}</em>` : ''}</h2>${btnIco('ponto-fechar', 'xmark', 'Fechar')}</header>
        <div class="pt-horas">${Array.from({ length: campos }, (_, i) => `<label><span>${esc(rotulo(i))}</span><input type="time" name="m${i}" value="${esc(m[i] || '')}"></label>`).join('')}</div>
        <p class="meta pt-nota">Se um horário for menor que o anterior, o Tyba entende que virou o dia (turno da noite).</p>
        <div class="pt-linha2"><label><span>Tipo do dia</span><select name="t">${Object.entries(P.TIPOS).map(([k, v]) => `<option value="${k}" ${(d.t || '') === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>
          <label><span>Observação</span><input type="text" name="o" maxlength="200" value="${esc(d.o || '')}" placeholder="opcional"></label></div>
        <dl class="pt-memoria" aria-label="Como o dia foi calculado">${rows}</dl>
        ${r.avisos.length ? `<ul class="pt-avisos">${r.avisos.map((a) => `<li>${ic('priority-high')}<span>${esc(a)}</span></li>`).join('')}</ul>` : ''}
        <div class="pt-botoes"><button class="btn-1" type="submit">${ic('check')}Guardar</button>${(d.m || d.t || d.o) ? btn('ponto-limpar', ic('trash') + 'Limpar dia', `data-d="${iso}"`, 'btn-f btn-perigo') : ''}<span class="espaco"></span>${btn('ponto-fechar', 'Cancelar', '', 'btn-f')}</div>
      </form></section>`;
  }
  function configHTML(c) {
    const b = c.banco, sem = P.semanaMin(c), primeira = !dados().iniciado;
    const num = (n, v, extra) => `<input type="number" inputmode="numeric" name="${n}" value="${v}" min="0" ${extra || ''}>`;
    return `<section class="cartao pt-config" aria-label="Configuração do ponto"><form data-form="ponto-config">
      <header class="pt-cab"><h2>${primeira ? 'Comece pela sua jornada' : 'Configurar o ponto'}</h2>${primeira ? '' : btnIco('ponto-fechar', 'xmark', 'Fechar')}</header>
      ${primeira ? '<p class="meta">Escolha um atalho ou digite a sua jornada. O resto já vem com os padrões da CLT e você ajusta quando quiser.</p>' : ''}
      <fieldset><legend>Jornada</legend>
        <div class="pt-atalhos">${PRESETS.map((p) => btn('ponto-preset', esc(p.nome), `data-p="${p.id}"`, 'btn-f btn-p')).join('')}</div>
        <div class="pt-semana">${[1, 2, 3, 4, 5, 6, 0].map((i) => `<label><span>${SEMANA[i]}</span><input type="text" inputmode="numeric" name="jd${i}" value="${c.jornada[i] ? fmt(c.jornada[i]) : ''}" placeholder="folga" aria-label="Jornada de ${SEMANA_LONGA[i].toLowerCase()}"></label>`).join('')}</div>
        <p class="meta">Total: <b>${fmt(sem)}</b> por semana. ${sem > 42 * 60 ? 'A PEC do fim da escala 6x1 (promulgada em out/2026) baixa o limite para 42h em 16/12/2026 e para 40h cerca de um ano depois. Confira com o seu RH.' : ''}</p>
        <div class="pt-linha2"><label><span>Entrada contratual</span><input type="time" name="he" value="${esc(c.horario.e)}"></label><label><span>Saída contratual</span><input type="time" name="hs" value="${esc(c.horario.s)}"></label></div>
        <p class="meta">Opcional. Com os dois horários o Tyba aplica a tolerância em cada marcação (como manda a lei). Sem eles, compara o total do dia.</p>
        <label class="pt-um"><span>Intervalo pré-assinalado (min)</span>${num('pre', c.pre, 'max="240"')}</label>
        <p class="meta">Usado quando o dia só tem entrada e saída: o Tyba desconta esse intervalo. Use 0 se você sempre marca a saída e a volta.</p></fieldset>
      <fieldset><legend>Tolerância (art. 58, §1º)</legend>
        <div class="pt-linha2"><label><span>Por marcação (min)</span>${num('tolMarc', c.tolMarc, 'max="5"')}</label><label><span>Por dia (min)</span>${num('tolDia', c.tolDia, 'max="10"')}</label></div>
        <p class="meta">A lei dá até 5 min em cada marcação e 10 min no dia. Passou de qualquer limite, vale todo o tempo real. Use 0 para desligar.</p></fieldset>
      <fieldset><legend>Banco de horas</legend>
        <label class="pt-check"><input type="checkbox" name="bancoAtivo" ${b.ativo ? 'checked' : ''}><span>Minha empresa usa banco de horas</span></label>
        <div class="pt-linha2"><label><span>Prazo para compensar</span><select name="bancoPrazo"><option value="6" ${b.prazo !== 12 ? 'selected' : ''}>6 meses (acordo individual)</option><option value="12" ${b.prazo === 12 ? 'selected' : ''}>12 meses (acordo coletivo)</option></select></label>
          <label><span>Começou a contar em</span><input type="date" name="bancoInicio" value="${esc(b.inicio)}"></label></div>
        <div class="pt-linha2"><label><span>Saldo nessa data</span><input type="text" inputmode="text" name="bancoSaldoIni" value="${b.saldoIni ? fmt(b.saldoIni) : ''}" placeholder="0:00 (ou −2:30)"></label>
          <label><span>Domingo e feriado</span><select name="bancoDomFer"><option value="pagar" ${b.domFer !== 'banco' ? 'selected' : ''}>Pagar a 100%</option><option value="banco" ${b.domFer === 'banco' ? 'selected' : ''}>Ir pro banco</option></select></label></div>
        <label class="pt-check"><input type="checkbox" name="bancoFaltaBanco" ${b.faltaBanco ? 'checked' : ''}><span>Faltas saem do banco (em vez de descontar)</span></label></fieldset>
      <fieldset><legend>Noturno (22h às 5h)</legend>
        <label class="pt-check"><input type="checkbox" name="reduzida" ${c.reduzida ? 'checked' : ''}><span>Hora noturna reduzida (52min30s)</span></label>
        <label class="pt-check"><input type="checkbox" name="prorroga" ${c.prorroga ? 'checked' : ''}><span>Adicional também depois das 5h, se a jornada começou à noite (Súmula 60)</span></label></fieldset>
      <fieldset><legend>Período, salário e feriados</legend>
        <div class="pt-linha2"><label><span>O mês do ponto fecha</span><select name="fechamento"><option value="0" ${!c.fechamento ? 'selected' : ''}>No último dia do mês</option>${Array.from({ length: 28 }, (_, i) => `<option value="${i + 1}" ${c.fechamento === i + 1 ? 'selected' : ''}>No dia ${i + 1}</option>`).join('')}</select></label>
          <label><span>Salário bruto (R$)</span><input type="text" inputmode="decimal" name="salario" value="${c.salario ? String(c.salario).replace('.', ',') : ''}" placeholder="opcional"></label></div>
        <label><span class="pt-rot">Feriados locais (um por linha, ex.: 24/10 ou 13/06/2027)</span><textarea name="feriados" rows="2" placeholder="Os nacionais já estão incluídos">${esc(c.feriados.join('\n'))}</textarea></label></fieldset>
      <div class="pt-botoes"><button class="btn-1" type="submit">${ic('check')}Guardar configuração</button><span class="espaco"></span>${primeira ? '' : btn('ponto-fechar', 'Cancelar', '', 'btn-f')}</div>
    </form></section>`;
  }
  const tile = (rot, val, sub, cls) => `<div class="pt-tile ${cls || ''}"><span class="pt-tile-rot">${esc(rot)}</span><b>${val}</b>${sub ? `<span class="pt-tile-sub">${sub}</span>` : ''}</div>`;
  const reais = (v) => 'R$ ' + v.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');

  function renderPonto() {
    const e = est(), c = cfg(), hojeIso = hoje();
    if (!dados().iniciado) e.cfg = true;
    const ref = e.ref || hojeIso, per = P.periodoDe(ref, c.fechamento), res = P.calcPeriodo(c, dias(), per.ini, per.fim), t = res.tot;
    const em = andamentoHoje(c), dHoje = dias()[hojeIso] || {}, nHoje = (dHoje.m || []).length, tipoHoje = dHoje.t || '';
    const sem = semanaAtual(c), limSem = P.semanaMin(c);
    const banco = P.calcBanco(c, dias(), hojeIso);
    const dinheiro = P.dinheiro(c, t);
    const pagas = t.extra50 + t.extra100, noPeriodoAtual = hojeIso >= per.ini && hojeIso <= per.fim;
    const avisos = res.dias.filter((r) => r.avisos.length);

    const hojeCard = `<section class="cartao pt-hoje" aria-label="Hoje">
      <div class="pt-hoje-topo"><div><p class="meta">Hoje · ${SEMANA[P.dow(hojeIso)]}, ${dataCurta(hojeIso)}${P.nomeFeriado(c, hojeIso) ? ' · ' + esc(P.nomeFeriado(c, hojeIso)) : ''}</p>
        <p class="pt-grande" aria-label="Trabalhado hoje">${fmt(em.trabalhado)}</p><p class="meta">${em.aberto ? 'trabalhado até agora' : nHoje ? 'trabalhado hoje' : 'nada registrado ainda'}</p></div>
        ${tipoHoje ? `<p class="pt-tipo">${esc(P.TIPOS[tipoHoje])}</p>` : btn('ponto-agora', ic('clock') + 'Registrar ' + rotulo(nHoje).toLowerCase(), '', 'btn-1 pt-bater')}</div>
      ${nHoje ? `<ul class="pt-chips" aria-label="Horários de hoje">${dHoje.m.map((h, i) => `<li><span>${esc(rotulo(i))}</span><b>${esc(h)}</b></li>`).join('')}</ul>` : ''}
      <p class="meta pt-hoje-rodape">${em.previsto ? 'Saída prevista <b>' + em.previsto + '</b> · ' : ''}Semana <b>${fmt(sem)}</b>${limSem ? ' de ' + fmt(limSem) : ''}</p>
      ${btn('ponto-editar', ic('edit-pencil') + 'Ajustar horários de hoje', `data-d="${hojeIso}"`, 'btn-f btn-p')}</section>`;

    const bancoCard = c.banco.ativo ? (banco ? `<section class="cartao pt-banco" aria-label="Banco de horas">
      <header class="pt-cab"><h2>Banco de horas</h2><span class="pt-banco-saldo ${banco.saldo < 0 ? 'neg' : ''}">${fmt(banco.saldo, true)}</span></header>
      <p class="meta">${banco.credito ? 'Crédito de ' + fmt(banco.credito) : 'Sem crédito'}${banco.divida ? ' · devendo ' + fmt(banco.divida) : ''}${banco.prox ? ' · a primeira parte (' + fmt(banco.prox.min) + ') vence em ' + dataLonga(banco.prox.data) : ''}</p>
      ${banco.vencidas ? `<p class="pt-venc">${ic('priority-high')}<span>${fmt(banco.vencidas)} passaram do prazo de ${banco.prazo} meses sem compensar. Pela regra geral, devem ser pagas como hora extra (+50%).</span></p>` : ''}</section>`
      : `<section class="cartao pt-banco"><p class="meta">${ic('priority-high')} Informe a data em que o banco começou a contar, em Configurar.</p></section>`) : '';

    const tiles = [
      tile('Contado no período', fmt(t.apurado), 'de ' + fmt(t.contratado) + ' da jornada'),
      tile('Saldo', fmt(t.saldo, true), t.diasTrabalhados + (t.diasTrabalhados === 1 ? ' dia' : ' dias') + ' com ponto', t.saldo > 0 ? 'pos' : t.saldo < 0 ? 'neg' : ''),
      pagas ? tile('Horas extras (a pagar)', fmt(pagas), '50%: ' + fmt(t.extra50) + ' · 100%: ' + fmt(t.extra100)) : '',
      c.banco.ativo && (t.bancoCredito || t.bancoDebito) ? tile('Movimento no banco', fmt(t.bancoCredito - t.bancoDebito, true), '+' + fmt(t.bancoCredito) + ' · −' + fmt(t.bancoDebito)) : '',
      t.desconto ? tile('A descontar', fmt(t.desconto), t.faltas ? t.faltas + (t.faltas === 1 ? ' falta' : ' faltas') + ' e atrasos' : 'atrasos e saídas antes', 'neg') : '',
      t.noturno ? tile('Noturno', fmt(t.noturno), fmt(t.noturnoReal) + ' reais após 22h') : '',
      t.intervaloFalta ? tile('Intervalo suprimido', fmt(t.intervaloFalta), 'pago com +50%') : '',
      t.interjornada ? tile('Descanso entre jornadas', '−' + fmt(t.interjornada), 'abaixo das 11h') : '',
      dinheiro ? tile('Estimativa em R$', reais(dinheiro.total), 'hora de ' + reais(dinheiro.valorHora) + ' · sem DSR') : ''
    ].join('');

    const nav = `<div class="pt-periodo"><div class="pt-nav">${btnIco('ponto-prev', 'nav-arrow-left', 'Período anterior')}<div><h2>${esc(dataCurta(per.ini))} a ${esc(dataLonga(per.fim))}</h2><p class="meta">${c.fechamento ? 'Fecha no dia ' + c.fechamento : 'Mês fechado'}${noPeriodoAtual ? ' · período atual' : ''}</p></div>${btnIco('ponto-next', 'nav-arrow-right', 'Próximo período')}</div>${noPeriodoAtual ? '' : btn('ponto-hoje', 'Voltar para hoje', '', 'btn-f btn-p')}</div>`;

    const avisosCard = avisos.length ? `<section class="cartao pt-atencao" aria-label="Avisos do período"><button type="button" class="pt-atencao-cab" data-act="ponto-avisos" aria-expanded="${e.avisos}">${ic('priority-high')}<span>${avisos.length} ${avisos.length === 1 ? 'dia pede' : 'dias pedem'} atenção neste período</span>${ic(e.avisos ? 'nav-arrow-up' : 'nav-arrow-down')}</button>
      ${e.avisos ? `<ul class="pt-avisos">${avisos.map((r) => `<li><b>${esc(dataCurta(r.iso))} ${SEMANA[r.dow]}</b><span>${esc(r.avisos.join(' '))}</span></li>`).join('')}</ul>` : ''}</section>` : '';

    const regras = `<details class="cartao pt-regras"><summary>Como o Tyba calcula</summary><ul>
      <li><b>Tolerância:</b> até 5 min em cada marcação (entrada e saída do dia) e 10 min no dia não geram extra nem desconto (CLT art. 58, §1º; Súmula 366 do TST). Passou disso, conta o tempo real inteiro.</li>
      <li><b>Intervalo:</b> mais de 4h até 6h pedem 15 min; mais de 6h pedem 1h. Só o trecho suprimido é pago, com +50% (art. 71, §4º). Exatamente 6h ainda é 15 min.</li>
      <li><b>Descanso entre jornadas:</b> mínimo de 11h (art. 66).</li>
      <li><b>Hora extra:</b> +50% em dias úteis e +100% em domingos e feriados. O limite é 2h extras por dia (art. 59).</li>
      <li><b>Noturno:</b> 22h às 5h, adicional de 20% e hora reduzida de 52min30s: cada hora noturna real vale 1h08min34s (art. 73).</li>
      <li><b>Banco de horas:</b> acordo individual compensa em até 6 meses; acordo ou convenção coletiva, em até 12 (art. 59, §§2º e 5º). O crédito mais antigo é compensado primeiro.</li>
      <li><b>Valores em R$:</b> estimativa simples (salário ÷ horas da semana × 5), sem DSR, férias, 13º nem INSS.</li>
      <li>Convenção ou acordo coletivo da sua categoria pode mudar estas regras. Isto é uma ferramenta de conferência, não é assessoria jurídica nem substitui o espelho de ponto da empresa.</li></ul></details>`;

    main.innerHTML = `<header class="pagina-cab"><h1>${ic('clock')}Ponto</h1>${btnIco('ponto-config', 'settings', 'Configurar o ponto')}</header>
      ${e.cfg ? configHTML(c) : ''}
      ${e.cfg && !dados().iniciado ? '' : hojeCard}
      ${e.edit && !e.cfg ? editorHTML(e.edit, c) : ''}
      ${e.cfg && !dados().iniciado ? '' : bancoCard + nav + `<div class="pt-tiles">${tiles}</div>` + avisosCard + `<ul class="pt-lista" aria-label="Dias do período">${res.dias.map((r) => linhaHTML(r, dias()[r.iso], hojeIso)).join('')}</ul>` + regras}`;
  }

  return { renderPonto, agora, editar, fechar, alternarConfig, navegar, alternarAvisos, limparDia, salvarDia, aplicarPreset, salvarConfig };
};
