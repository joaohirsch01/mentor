-- Tabela de digests do Mapa 360
CREATE TABLE IF NOT EXISTS mapa_360_digest (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL DEFAULT 'joao',
  resultado text,
  prompt_usado text,
  entradas_analisadas integer DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE mapa_360_digest ENABLE ROW LEVEL SECURITY;
CREATE POLICY "allow all" ON mapa_360_digest FOR ALL USING (true) WITH CHECK (true);

-- Digest gerado a partir das sessões de psicologia (10 sessões, gpt-4o-mini)
INSERT INTO mapa_360_digest (user_id, resultado, prompt_usado, entradas_analisadas) VALUES (
'joao',
'## Quem você é?
João é uma pessoa com uma busca profunda por autoconhecimento e autenticidade, valoriza agir com responsabilidade e presença. Seu caráter é marcado pela capacidade de reconhecer falhas sem se identificar com elas — entende que errou e que vai aprender, sem usar a culpa como punição. Tem uma visão de mundo que separa o ego das escolhas conscientes, e usa essa distinção como bússola para decisões. É alguém que se incomoda profundamente com desalinhamento interno — quando age contra seus valores, a dissonância é forte e imediata.

## Momento de Vida
Saiu de um relacionamento de anos com Jade, que incluía dinâmicas de manipulação, controle e isolamento social. Está morando sozinho pela primeira vez em um novo apartamento, saindo de um período de alta dependência de maconha (3–4k por mês), álcool nos finais de semana e gastos impulsivos que geraram dívidas recorrentes. Retomou esportes e rotina física, com recaídas ocasionais no álcool nos fins de semana. Trabalha com renda própria (investimentos/negócios). Está em processo ativo de psicoterapia, com sessões regulares desde o início de 2025.

## Problemas
**1. Dependência de substâncias com recaídas.** Após parar com a maconha diária (que chegou a 3–4k/mês e agravou asma que havia remitido na infância), ainda consome álcool nos fins de semana, ficando "o fim de semana inteiro me sentindo um lixo". A substância funciona como válvula de escape do desconforto e como âncora social disfuncional.

**2. Impulsividade financeira como mecanismo de fuga.** Gastou consistentemente mais do que ganhou por anos — 7k em dívida acumulada, uso de Ifood 3–4x/semana, compras como busca de alívio emocional. Tirou lucros de investimentos para cobrir gastos de consumo. O padrão persiste mesmo com consciência dele.

**3. Identidade fragmentada pós-relacionamento tóxico.** O relacionamento com Jade retirou seu senso de valor próprio — ele fazia tudo, era tratado como insuficiente, e internalizou isso. Resultado: dificuldade em perceber seu próprio valor, motivação flutuante, tendência a tolerar situações de desrespeito por mais tempo do que deveria.

**4. Dificuldade em estar consigo mesmo sem distração.** Descreve "dificuldade de viver fora de telas" como mental, não física. A mente resiste ao silêncio e ao presente — busca constantemente estímulo externo (telas, comida, substâncias) para não sentir o desconforto de estar parado.

## Padrões
**Fuga do desconforto como padrão central.** Maconha, álcool, Ifood, compras e telas exercem a mesma função: interromper o contato com sentimentos difíceis antes que possam ser processados. O mecanismo não é preguiça — é um sistema de proteção construído ao longo de anos de desconforto não elaborado. Quando uma válvula fecha, outra abre.

**Identificação com narrativas negativas sobre si mesmo.** A mente apresenta sistematicamente o caso mais pessimista: "estou destruído", "perdi dinheiro de novo", "não consigo me controlar". Esse padrão foi alimentado durante anos pelo relacionamento com Jade, que reforçava a imagem de insuficiência. A consciência desse movimento existe, mas a reatividade ainda é alta.

**Decisões desalinhadas com identidade consciente.** Sabe o que quer, sabe o que não serve — e ainda assim se deixa atrair por caminhos que "no fundo já sabia que não faziam sentido". Isso inclui o relacionamento, amizades tóxicas, padrões de consumo. O gap entre o que vê claramente e o que faz é o terreno onde mais sofre.

**Ruminação e revisitação do passado como loop.** O cérebro revisita perdas, injustiças e erros como se pudesse corrigi-los retroativamente. Esse loop esgota sem produzir resolução. A consciência tolleana (observar o pensamento sem se fundir com ele) é reconhecida intelectualmente, mas ainda não é um reflexo automático.

## Objetivos
Quer construir uma vida onde a presença seja o modo padrão de funcionamento — não um esforço, mas uma forma de ser. Busca romper definitivamente com as substâncias e o gasto impulsivo não como disciplina externa, mas como consequência de estar mais conectado consigo mesmo. Quer relações — amizades e eventual relacionamento — que elevem, onde não precise se diminuir para ser aceito. Seu objetivo mais fundo: ser a melhor companhia de si mesmo, não precisar de nada externo para estar bem consigo.',
'digest_sessoes_psicologo_v1',
10
);
