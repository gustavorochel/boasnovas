# BOASNOVAS — CONTEXTO DO PROJETO

## 1. Visão geral

Estamos desenvolvendo uma plataforma web para a escola de música Boas Novas, um projeto social sem fins lucrativos.

A plataforma permitirá que professores, pais/responsáveis e administradores acessem um calendário compartilhado de reuniões, aulas, atividades e eventos da escola.

O projeto deve ser simples, seguro, responsivo e ter custo de infraestrutura de R$ 0 por mês.

Público estimado: 20 a 30 usuários.

## 2. Objetivos do MVP

- Sistema de autenticação.
- Controle de acesso por perfil.
- Cadastro e gerenciamento de usuários.
- Cadastro de alunos.
- Associação de alunos a responsáveis.
- Associação de alunos a professores.
- Calendário de eventos.
- Criação, edição e exclusão de eventos conforme permissões.
- Visualização de eventos gerais e específicos.

Não desenvolver inicialmente módulos financeiros, pagamentos, matrículas online ou mensalidades.

## 3. Stack tecnológica

- React
- Vite
- TypeScript
- Tailwind CSS
- shadcn/ui
- Supabase
- PostgreSQL
- Supabase Auth
- Supabase Row Level Security (RLS)
- FullCalendar
- React Router
- GitHub
- Vercel (desde que o projeto seja elegível ao plano gratuito)

Priorizar soluções gratuitas e open source.

## 4. Banco de dados

Projeto Supabase: boasnovas

Project URL:
https://agxwdsvfoowkbqknompw.supabase.co

Região: São Paulo, Brasil.

Não armazenar credenciais ou chaves secretas neste arquivo.

Entidades inicialmente planejadas:

- profiles: dados e perfil dos usuários.
- students: alunos.
- guardian_students: relacionamento entre responsáveis e alunos.
- teacher_students: relacionamento entre professores e alunos.
- events: eventos e atividades.
- event_students: relacionamento entre eventos e alunos.

A autenticação será feita pelo Supabase Auth.

## 5. Perfis e permissões

### Administrador
- Acesso completo.
- Cadastro e gerenciamento de usuários.
- Cadastro e gerenciamento de alunos.
- Associação de alunos a professores e responsáveis.
- Visualização de todos os eventos.
- Criação, edição e exclusão de qualquer evento.

### Professor
- Visualização do calendário geral.
- Visualização de eventos relacionados aos seus alunos.
- Criação de eventos próprios.
- Edição e exclusão dos próprios eventos.
- Não pode cadastrar usuários.
- Não pode alterar relacionamentos entre alunos, professores e responsáveis.

### Responsável
- Visualização do calendário geral.
- Visualização de eventos específicos dos próprios filhos.
- Não pode criar, editar ou excluir eventos.
- Não pode cadastrar usuários.

O calendário dos responsáveis deve combinar eventos gerais da escola com eventos específicos dos filhos.

## 6. Regras de visibilidade dos eventos

Existem dois tipos de audiência:

- school: eventos gerais, visíveis a todos os usuários autenticados.
- students: eventos relacionados a alunos específicos.

Eventos específicos devem ser visíveis somente aos administradores, aos professores autorizados e aos responsáveis dos alunos relacionados.

## 7. Segurança

- Todas as permissões devem ser verificadas no backend/banco.
- Utilizar Supabase RLS.
- Nunca confiar apenas em verificações de frontend.
- Não disponibilizar service_role no navegador.
- Usuários não podem alterar seu próprio papel.
- Cadastro de usuários exclusivamente por administradores.
- Proteger informações pessoais de crianças e adolescentes.
- Considerar os requisitos da LGPD e o melhor interesse dos menores.

## 8. Diretrizes de desenvolvimento

- Utilizar TypeScript.
- Manter componentes reutilizáveis.
- Separar componentes, páginas, serviços, tipos e configurações.
- Evitar complexidade desnecessária.
- Priorizar legibilidade e manutenção.
- Não introduzir dependências pagas.
- Trabalhar em pequenas entregas.
- Testar permissões antes de considerar funcionalidades concluídas.

## 9. Roadmap

1. Preparação do ambiente e estrutura inicial.
2. Integração com Supabase.
3. Autenticação e login.
4. Cadastro e gerenciamento de usuários.
5. Cadastro e relacionamentos de alunos.
6. Implementação das permissões.
7. Calendário e CRUD de eventos.
8. Dashboard.
9. Testes de segurança e deploy.

## 10. Estado atual

- Conta GitHub existente e conectada à Vercel e ao Supabase.
- Projeto Supabase boasnovas criado na região São Paulo.
- VS Code instalado.
- Codex conectado ao VS Code.
- A implementação ainda está no início.

Antes de implementar funcionalidades, analise o estado atual do repositório e identifique o que já existe.

Não recrie arquivos ou estruturas sem necessidade.

Primeiro, apresente uma proposta de estrutura de pastas e um plano para a primeira entrega: integração com Supabase e autenticação.

Todas as decisões e arquivos devem utilizar o nome boasnovas para identificar o projeto.
