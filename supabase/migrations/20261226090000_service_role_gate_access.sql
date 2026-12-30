begin;

-- Skrip operator (scripts/buat-akun.mjs) memakai service_role lewat Data API.
--
-- Migration 20261224090000 memasang school_gate.check_request() sebagai pre-request
-- PostgREST, yang dijalankan setelah berganti ke peran pemanggil. Izinnya hanya
-- diberikan kepada anon dan authenticated, sehingga setiap permintaan service_role
-- ditolak 42501 dan akun tidak bisa dibuat atau disetel ulang.
--
-- Aturan 2FA pengguna tidak berubah: service_role tidak punya auth.uid(), jadi
-- session_meets_mfa() sudah mengizinkannya.
grant usage on schema school_gate to service_role;
grant execute on function school_gate.check_request() to service_role;

-- Hak tabel yang dipakai skrip ditulis eksplisit agar tidak bergantung pada hak
-- bawaan project. Di project yang sudah memberi hak penuh, bagian ini tidak
-- mengubah apa pun.
grant select, update (full_name, role) on public.profiles to service_role;
grant insert on public.profile_role_changes to service_role;

commit;
