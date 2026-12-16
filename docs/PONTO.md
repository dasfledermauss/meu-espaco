# Ponto (calculadora de jornada)

Aba **Ponto** da Agenda. Lance os horários de cada dia (ou use “Registrar agora”) e o Tyba calcula o que contou, o saldo, extras, noturno, banco de horas e avisos. Os dados ficam em `S.perfil.ponto = { config, dias: { 'AAAA-MM-DD': { m: ['08:00', …], t: tipo, o: obs } } }` e sincronizam com a conta. Código: `assets/js/pontocalc.js` (contas puras) e `assets/js/ponto.js` (tela). Testes: `tests/ponto_calc_teste.js` (contas conferidas à mão) e o fluxo em `tests/run.js`.

> Ferramenta de conferência. **Não é assessoria jurídica** e não substitui o espelho de ponto da empresa. Convenção ou acordo coletivo pode mudar estas regras.

## Regras usadas
| Tema | Regra no Tyba | Base |
|---|---|---|
| Tolerância | Até 5 min em cada marcação (entrada e saída do dia) e 10 min no dia: não geram extra nem desconto. Passou de um limite, conta o tempo real todo. Sem horário contratual informado, compara o total do dia (±10 min). Configurável (0 desliga; convenção coletiva pode ampliar) | CLT art. 58 §1º; Súmula 366 TST; Súmula 449 TST |
| Intervalo | Mais de 4h até 6h: 15 min; mais de 6h: 1h (exatas 6h = 15 min). Só o trecho suprimido é pago, com +50%. Acima de 2h gera aviso. Dia só com entrada e saída usa o intervalo pré-assinalado configurado | CLT art. 71 e §4º; Portaria MTP 671/2021 |
| Descanso entre jornadas | Mínimo de 11h; a falta aparece como aviso | CLT art. 66 |
| Hora extra | +50% em dias úteis; +100% em domingos e feriados; aviso acima de 2h/dia ou 10h trabalhadas | CLT art. 59 |
| Noturno | 22h–5h, +20%, hora de 52min30s (cada hora real vale 8/7). Opcional: adicional após as 5h quando a jornada começou à noite | CLT art. 73; Súmula 60 TST |
| Banco de horas | Prazo 6 meses (individual) ou 12 (coletivo). Crédito mais antigo é compensado primeiro; dívida e crédito vencido são mostrados | CLT art. 59 §§2º, 5º, 6º |
| Feriados | Nacionais calculados (inclui Sexta-feira Santa e Consciência Negra desde 2024); locais pelo usuário | — |
| Valores em R$ | Hora = salário ÷ (horas da semana × 5) (44h→220, 42h→210, 40h→200). Sem DSR, férias, 13º, INSS | — |

## Decisões e limites
- Dias sem registro não contam (não viram falta sozinhos); faltas e folgas são marcadas pelo tipo do dia.
- Feriado em dia útil: sem registro não cobra; com registro, tudo é extra a 100%.
- Extras de domingo/feriado são pagos por padrão mesmo com banco (configurável).
- Jornada semanal: a PEC do fim da escala 6x1 (promulgada em 16/10/2026) baixa o limite para 42h em 16/12/2026 e para 40h cerca de um ano depois; a tela só avisa, quem define a jornada é você.
- Não calculado: DSR, reflexos, 12x36, turnos de revezamento, trabalho intermitente.

## Fontes
Art. 58, 59, 66, 71, 73 da CLT; Súmulas 60, 366, 449 do TST; Lei 13.467/2017; Portaria MTP 671/2021; notícias sobre a PEC 221/2019 (Agência Brasil, Migalhas, Mayer Brown, out/2026).
