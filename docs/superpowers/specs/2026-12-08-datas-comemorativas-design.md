# Datas comemorativas (tema de Natal) — desenho curto

Pedido do dono em 08/12/2026.

## Intenção
Lembrar a data comemorativa para quem entra no site e no sistema. Agora só
o Natal; depois outros temas (ex.: mês dos namorados) entram na mesma tela.

## O que muda
- **Configurações → Geral → Datas comemorativas**: lista de temas com
  mostrar/ocultar. Só "Natal" cadastrado. Configuração **geral do servidor**
  (sem campo): tabela `settings` já existente, `campo_id` e `church_id`
  nulos, chave `datas_comemorativas`, valor JSON `{ "natal": true }`.
  Sem mudança de schema.
- **Home pública**: com o Natal ligado, os símbolos flutuantes de hoje
  (arca, bíblia…) dão lugar a figuras de Natal no **mesmo traço fino**:
  estrela de Belém, anjos, pastores, ovelhas, Maria e José, menino na
  manjedoura. Aparecem na ordem da história, ficam alguns segundos, somem
  e o ciclo recomeça sem parar. Respeita "reduzir movimento".
- **Sistema (logo MRM da barra lateral)**: raminho verde de pinheiro no
  canto do quadrado da logo e neve leve caindo só nesse bloco.

## Abordagens
1. Relances em sequência no traço atual — **escolhida pelo dono**.
2. Presépio único como fundo — foge do estilo de relances.
3. Animação pronta (vídeo/Lottie) — pesada e depende de arte de terceiros.

## Permissão
Módulo novo `settings_datas_comemorativas` (Configurações), admin por
padrão; o botão mostrar/ocultar e a rota que grava usam a chave
`settings_datas_comemorativas.datas_comemorativas.mostrar_ocultar` (herda o "Editar"). A
leitura do tema é pública (home sem login).

## Ajustes pedidos depois (08/12)
- Referência bíblica em cada ato da cena (Mt 2:2, Lc 2:14, Lc 2:8, Lc 2:11).
- Logo: no lugar do raminho, neve acumulada no canto e flocos brancos caindo
  só por cima do quadrado da logo (sem neve no resto do bloco).
- Outras datas só na logo, no mesmo padrão (enfeite no canto + partículas
  caindo): Ano Novo, Páscoa, Dia das Mães, Dia dos Namorados, Dia do Pastor,
  Dia dos Pais, Dia das Crianças, Dia da Bíblia. A home só muda no Natal.
- Um tema por vez: ligar um desliga os outros (tela e servidor).

## Fora do escopo
Agenda automática por data, tema no app mobile.
