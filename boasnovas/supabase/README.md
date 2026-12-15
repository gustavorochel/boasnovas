# Configuração do Supabase para usuários

O fluxo de contas sem senha usa um código inicial único, gerado pelo painel administrativo e entregue diretamente à pessoa. Nenhum e-mail é enviado pelo sistema.

## Ativar no projeto Supabase

1. No SQL Editor do Supabase, execute `migrations/20261218000000_user_activation.sql`. As migrations anteriores de profiles, códigos iniciais e permissões para `service_role` já devem ter sido aplicadas. A permissão de `service_role` foi aplicada manualmente durante a configuração inicial.
2. No terminal, abra a pasta `boasnovas/boasnovas` e autentique a CLI do Supabase:

   ```powershell
   npx.cmd supabase login
   npx.cmd supabase link --project-ref agxwdsvfoowkbqknompw
   ```

3. Publique as duas Edge Functions:

   ```powershell
   npx.cmd supabase functions deploy admin-create-user
   npx.cmd supabase functions deploy set-first-password
   npx.cmd supabase functions deploy admin-set-user-active
   ```

As funções usam as variáveis padrão disponibilizadas pelo Supabase no ambiente Edge. Nenhuma chave secreta deve ser colocada no `.env` do frontend.

## Fluxo

- O administrador cria uma conta pelo painel e recebe um código inicial, exibido uma única vez.
- O código expira em sete dias. Se necessário, o administrador pode gerar outro enquanto a conta aguarda ativação.
- A pessoa informa e-mail, código e uma senha com pelo menos 12 caracteres.
- O código só pode ser consumido uma vez. A senha é definida pelo Auth do Supabase.
- O administrador pode inativar ou reativar uma conta. A última conta administradora ativa e a própria conta do administrador não podem ser inativadas.
- A migration adiciona `is_active_user()` para que as futuras políticas RLS de alunos e eventos também neguem acesso a contas inativas.

## Portal do aluno

Depois das migrations de ativação e permissões, execute `migrations/20261219000000_student_readonly_calendar.sql` no SQL Editor. Ela cria os vínculos de aluno, eventos e tarefas e aplica políticas RLS de leitura. Em seguida, execute `migrations/20261220000000_enable_calendar_realtime.sql` para atualizar os calendários abertos quando eventos ou vínculos forem alterados.

Publique novamente a função de criação para habilitar o perfil de aluno:

```powershell
npx.cmd supabase functions deploy admin-create-user
```

O administrador cria a conta escolhendo o perfil **Aluno(a)**. A função cria o vínculo entre o perfil e o cadastro do aluno. O aluno pode consultar eventos gerais e eventos associados ao seu próprio cadastro. Tarefas são itens do calendário com `event_type = 'task'`. Usuários autenticados recebem somente permissão de leitura nessas tabelas.
