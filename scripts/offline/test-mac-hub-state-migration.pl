#!/usr/bin/env perl
use strict;
use warnings;
use Test::More;
use File::Path qw(make_path);
use File::Spec;
use File::Temp qw(tempdir);
use Digest::SHA qw(sha256_hex);

sub dirname {
  my ($path) = @_;
  $path =~ s{/[^/]+\z}{};
  return $path;
}

my $migration_helper = File::Spec->rel2abs(
  File::Spec->catfile(dirname(__FILE__), "migrate-mac-hub-state.pl"));
require $migration_helper;

sub write_fixture {
  my ($path, $bytes, $mode) = @_;
  my $parent = dirname($path);
  make_path($parent, { mode => 0700 }) unless -d $parent;
  open my $fh, ">", $path or die "fixture write failed";
  binmode $fh;
  print {$fh} $bytes or die "fixture write failed";
  close $fh;
  chmod($mode // 0600, $path);
}

sub read_fixture {
  my ($path) = @_;
  open my $fh, "<", $path or die "fixture read failed";
  binmode $fh;
  local $/;
  my $value = <$fh>;
  close $fh;
  return $value;
}

sub init_git_repo {
  my ($root, $tracked_content) = @_;
  write_fixture("$root/migration-fixture-source.txt", $tracked_content);
  system("git", "init", "-q", $root) == 0 or die "fixture git init failed";
  system("git", "-C", $root, "config", "user.email", "fixture\@example.invalid") == 0 or die "fixture git config failed";
  system("git", "-C", $root, "config", "user.name", "Migration Fixture") == 0 or die "fixture git config failed";
  system("git", "-C", $root, "add", "migration-fixture-source.txt") == 0 or die "fixture git add failed";
  system("git", "-C", $root, "commit", "-q", "-m", "migration fixture") == 0 or die "fixture git commit failed";
  open my $commit_fh, "-|", "git", "-C", $root, "rev-parse", "HEAD" or die "fixture git pin failed";
  my $commit = <$commit_fh>;
  close $commit_fh;
  chomp $commit;
  return $commit;
}

my $work = tempdir(CLEANUP => 1);
chmod 0700, $work;
my $source = "$work/old-root";
my $destination = "$work/new-root";
make_path($source, $destination, { mode => 0700 });
chmod 0700, $source, $destination;
my $source_commit = init_git_repo($source, "older physical checkout source\n");
my $destination_commit = init_git_repo($destination, "new reviewed destination source\n");
isnt($source_commit, $destination_commit, "old source and new destination have distinct Git pins");
write_fixture("$source/migration-fixture-source.txt", "legacy uncommitted source change is not copied\n");
is(MacHubMigration::source_git_tracked_state($source), "modified",
  "dirty old runtime source code is observed but does not block state migration");

# Fixture contents model immutable operational bytes; values are synthetic,
# never copied from or printed from a live installation.
my $old_env = "DATABASE_URL='postgresql://fixture-db/unchanged'\n" .
  "SESSION_SECRET=fixture-session-sentinel\n" .
  "NUCLEUS_CODEBOOK_PATH=$source/.nucleus/codebook.json\n" .
  "SPIDERCLAW_STATE_DIR=$source/.nucleus/state\n" .
  "SPIDERCLAW_KEYS_DIR=$source/.nucleus/spiderclaw-keys\n" .
  "NUCLEUS_CREDENTIALS_DIR=$source/.operator-custody/credentials\n" .
  "GP_INSTALLATION_RECEIPT_PATH=$source/.guardian-posse/installation-readiness.json\n" .
  "CUSTOM_ROOT_PATH=$source/keep-unrecognized\n";
write_fixture("$source/.env.offline", $old_env);
my %immutable = (
  ".nucleus/codebook.json" => "{\"immutable\":\"fixture-codebook\"}\n",
  ".nucleus/credentials/encoder/private-key.pem" => "fixture-encoder-private-pem-bytes\n",
  ".nucleus/credentials/decoder/public-key.pem" => "fixture-decoder-public-pem-bytes\n",
  ".nucleus/credentials/encoder/offline-queue.enc" => "\0fixture-encrypted-queue\377",
  ".nucleus/state/governance-journal.jsonl" => "{\"receipt\":\"fixture-signed-journal-reference\"}\n",
  ".nucleus/spiderclaw-keys/signing.pem" => "fixture-spiderclaw-signing-key-bytes\n",
  ".operator-custody/credentials/root-identity.pem" => "fixture-custom-root-identity-bytes\n",
  ".guardian-posse/installation-readiness.json" => "{\"immutableReceiptReference\":\"old-path\"}\n",
  ".guardian/journal.jsonl" => "{\"journal\":\"fixture\"}\n",
  ".spiderclaw/encrypted-queue.bin" => "\0fixture-spiderclaw-queue\377",
  ".governed-nucleus-anchor/anchor.pem" => "fixture-anchor-bytes\n",
  "hub-info.env" => "FIXTURE_HUB_INFO=unchanged\n",
);
for my $relative (sort keys %immutable) {
  write_fixture("$source/$relative", $immutable{$relative});
}

# Verify byte preservation, exact root-path rebinding, and private staged modes.
is(MacHubMigration::apply_migration($source, $destination, $destination_commit), 1, "first migration completes");
for my $relative (sort keys %immutable) {
  is(sha256_hex(read_fixture("$source/$relative")), sha256_hex(read_fixture("$destination/$relative")),
    "immutable bytes preserved: $relative");
  is((stat("$destination/$relative"))[2] & 0777, 0600, "copied file is private: $relative");
}
is((stat("$destination/.nucleus"))[2] & 0777, 0700, "copied state directory is private");
my $new_env = read_fixture("$destination/.env.offline");
like($new_env, qr/^DATABASE_URL='postgresql:\/\/fixture-db\/unchanged'$/m, "DATABASE_URL is not changed");
like($new_env, qr/^SESSION_SECRET=fixture-session-sentinel$/m, "session secret bytes are not changed");
like($new_env, qr/^NUCLEUS_CODEBOOK_PATH=\Q$destination\E\/.nucleus\/codebook\.json$/m, "known codebook path rebased");
like($new_env, qr/^SPIDERCLAW_KEYS_DIR=\Q$destination\E\/.nucleus\/spiderclaw-keys$/m, "known key directory rebased");
like($new_env, qr/^NUCLEUS_CREDENTIALS_DIR=\Q$destination\E\/.operator-custody\/credentials$/m,
  "custom root-relative credential custody is rebased");
like($new_env, qr/^GP_INSTALLATION_RECEIPT_PATH=\Q$destination\E\/.guardian-posse\/installation-readiness\.json$/m,
  "receipt file path rebased without editing its JSON bytes");
like($new_env, qr/^CUSTOM_ROOT_PATH=\Q$source\E\/keep-unrecognized$/m, "unknown root-looking env values are untouched");
ok(-f "$destination/.mac-hub-migration/receipt.txt", "private migration receipt is retained");
like(read_fixture("$destination/.mac-hub-migration/receipt.txt"), qr/NOT_INDEPENDENTLY_VERIFIED/,
  "database restore status is explicitly operator-attested");
like(read_fixture("$destination/.mac-hub-migration/receipt.txt"), qr/^source_git_identity=\Q$source_commit\E$/m,
  "receipt records the old source Git identity separately");
like(read_fixture("$destination/.mac-hub-migration/receipt.txt"), qr/^destination_commit=\Q$destination_commit\E$/m,
  "receipt pins the new destination source separately");
like(read_fixture("$destination/.mac-hub-migration/receipt.txt"), qr/^source_git_tracked_state=modified$/m,
  "receipt records old tracked-code state without trusting or copying it");
ok(!-e "$destination/.mac-hub-migration/NOT_READY", "completion clears NOT_READY");

# Re-running is a verified no-op; tampering fails closed rather than accepting
# a prior receipt or rotating/recreating an identity.
is(MacHubMigration::apply_migration($source, $destination, $destination_commit), 0, "exact rerun is a no-op");
write_fixture("$destination/.nucleus/credentials/encoder/private-key.pem", "tampered-fixture\n");
my $tamper_error = "";
eval { MacHubMigration::apply_migration($source, $destination, $destination_commit); 1 } or $tamper_error = $@;
like($tamper_error, qr/completed migration state differs/, "tampered migrated bytes invalidate rerun");
is(read_fixture("$source/.nucleus/credentials/encoder/private-key.pem"),
  $immutable{".nucleus/credentials/encoder/private-key.pem"}, "old key bytes remain untouched");
is(read_fixture("$destination/.operator-custody/credentials/root-identity.pem"),
  $immutable{".operator-custody/credentials/root-identity.pem"},
  "custom credential custody bytes are preserved without initializing a second root");

# A target collision is never overwritten; failed apply leaves the persistent
# NOT_READY marker and original source intact for a safe retry.
my $collision_root = "$work/collision-root";
make_path($collision_root, { mode => 0700 });
chmod 0700, $collision_root;
init_git_repo($collision_root, "older collision source\n");
write_fixture("$collision_root/.nucleus/state/journal.bin", "source-journal\n");
write_fixture("$collision_root/.guardian-posse/collision", "source-state\n");
my $collision_dest = "$work/collision-destination";
make_path($collision_dest, { mode => 0700 });
chmod 0700, $collision_dest;
my $collision_commit = init_git_repo($collision_dest, "new collision destination\n");
write_fixture("$collision_dest/.guardian-posse/collision", "existing-target-state\n");
my $collision_error = "";
eval { MacHubMigration::apply_migration($collision_root, $collision_dest, $collision_commit); 1 } or $collision_error = $@;
like($collision_error, qr/destination state collision/, "target collision refuses overwrite");
ok(-f "$collision_dest/.mac-hub-migration/NOT_READY", "failed apply leaves NOT_READY");
is(read_fixture("$collision_dest/.guardian-posse/collision"), "existing-target-state\n",
  "collision target bytes are preserved");
is(read_fixture("$collision_root/.guardian-posse/collision"), "source-state\n",
  "old root remains intact after failed apply");

# Symlinks and hard links are rejected before copy; no follow/copy behavior.
my $unsafe = "$work/unsafe-root";
make_path("$unsafe/.nucleus", { mode => 0700 });
chmod 0700, $unsafe, "$unsafe/.nucleus";
write_fixture("$unsafe/real", "fixture\n");
symlink("$unsafe/real", "$unsafe/.nucleus/link") or die "fixture symlink failed";
my $symlink_error = "";
eval { MacHubMigration::assert_safe_tree("$unsafe/.nucleus", "fixture"); 1 } or $symlink_error = $@;
like($symlink_error, qr/symlink/, "symlink traversal is rejected");
unlink "$unsafe/.nucleus/link";
link("$unsafe/real", "$unsafe/.nucleus/hardlink") or die "fixture hardlink failed";
my $hardlink_error = "";
eval { MacHubMigration::assert_safe_tree("$unsafe/.nucleus", "fixture"); 1 } or $hardlink_error = $@;
like($hardlink_error, qr/hard-linked/, "hard-linked state is rejected");

# Missing state is preserved as missing, not silently created or initialized.
my $missing_source = "$work/missing-source";
my $missing_dest = "$work/missing-destination";
make_path($missing_source, $missing_dest, { mode => 0700 });
chmod 0700, $missing_source, $missing_dest;
my $missing_dest_commit = init_git_repo($missing_dest, "new missing-state destination\n");
is(MacHubMigration::source_git_identity($missing_source), "non-git-runtime",
  "non-Git installed runtime is recorded honestly");
is(MacHubMigration::apply_migration($missing_source, $missing_dest, $missing_dest_commit), 1,
  "non-Git installed runtime with absent local state migrates without key initialization");
ok(!-e "$missing_dest/.nucleus", "missing Nucleus state stays missing");
like(read_fixture("$missing_dest/.mac-hub-migration/receipt.txt"), qr/^source_git_identity=non-git-runtime$/m,
  "receipt does not fabricate a source Git pin for installed runtime");

# External custody paths are neither copied nor rewritten; the old configured
# location remains authoritative rather than causing a fresh local identity.
my $external_root = "$work/external-key-custody";
make_path($external_root, { mode => 0700 });
chmod 0700, $external_root;
write_fixture("$external_root/external-key.pem", "fixture-external-custody-bytes\n");
my $external_source = "$work/external-source";
my $external_dest = "$work/external-destination";
make_path($external_source, $external_dest, { mode => 0700 });
chmod 0700, $external_source, $external_dest;
init_git_repo($external_source, "older external-custody source\n");
my $external_dest_commit = init_git_repo($external_dest, "new external-custody destination\n");
write_fixture("$external_source/.env.offline", "NUCLEUS_CREDENTIALS_DIR=$external_root\n");
is(MacHubMigration::apply_migration($external_source, $external_dest, $external_dest_commit), 1,
  "external credential custody migration fixture completes");
is(read_fixture("$external_dest/.env.offline"), "NUCLEUS_CREDENTIALS_DIR=$external_root\n",
  "external credential custody setting remains unchanged");
ok(!-e "$external_dest/.nucleus", "external credentials do not trigger default credential creation");
is(read_fixture("$external_root/external-key.pem"), "fixture-external-custody-bytes\n",
  "external custody bytes remain untouched");

# A live-state mutation detected between staging and publication leaves the
# destination blocked, even when the old runtime has no Git metadata.
my $changing_source = "$work/changing-source";
my $changing_dest = "$work/changing-destination";
make_path($changing_source, $changing_dest, { mode => 0700 });
chmod 0700, $changing_source, $changing_dest;
write_fixture("$changing_source/.guardian/journal.jsonl", "before\n");
my $changing_dest_commit = init_git_repo($changing_dest, "new mutation-test destination\n");
my $changing_error = "";
eval {
  MacHubMigration::apply_migration($changing_source, $changing_dest, $changing_dest_commit, {
    after_stage => sub { write_fixture("$changing_source/.guardian/journal.jsonl", "changed during apply\n"); },
  });
  1;
} or $changing_error = $@;
like($changing_error, qr/old source state changed during migration/,
  "mutation of old live state during apply is detected");
ok(-f "$changing_dest/.mac-hub-migration/NOT_READY",
  "old-state mutation leaves startup blocked");

# CLI contract: explicit apply without the required operator attestation refuses
# before platform probes or any filesystem changes.
my $helper = File::Spec->catfile(dirname(__FILE__), "migrate-mac-hub-state.pl");
my $preflight_command = "$^X \"$helper\" --source \"$source\" --destination \"$destination\" " .
  "--expected-source-commit $destination_commit 2>&1";
my $preflight_output = `$preflight_command`;
is($? >> 8, 0, "read-only preflight accepts an older dirty source and exact new destination pin");
like($preflight_output, qr/Read-only preflight completed/, "read-only preflight completes without an apply");
like($preflight_output, qr/Observed old-source Git identity: \Q$source_commit\E/,
  "read-only preflight reports the observed old Git identity separately");
my $command = "$^X \"$helper\" --source /not-used --destination /not-used --expected-source-commit " .
  ("d" x 40) . " --apply 2>&1";
my $output = `$command`;
is($? >> 8, 1, "apply without backup/restore attestation exits nonzero");
like($output, qr/--backup-restore-confirmed is required/, "missing attestation is explicit");
unlike($output, qr/fixture-session-sentinel|fixture-private-pem/, "diagnostics never reveal fixture secret content");

my $installer = File::Spec->catfile(dirname(__FILE__), "install-mac-hub.sh");
open my $installer_fh, "<", $installer or die "installer contract read failed";
my $installer_source = do { local $/; <$installer_fh> };
close $installer_fh;
my $migrate_at = index($installer_source, 'perl "$REPO_ROOT/scripts/offline/migrate-mac-hub-state.pl"');
my $env_model_at = index($installer_source, 'STORED_AI_PROVIDER="$(_read_env_value AI_PROVIDER_DEFAULT)"');
my $bootout_at = index($installer_source, 'launchctl bootout "gui/${REAL_UID}" "$PLIST_FILE"');
ok($migrate_at >= 0 && $env_model_at > $migrate_at && $bootout_at > $migrate_at,
  "installer runs migration before dotenv/model reads and any launchd bootout");
my $installer_command = "bash \"$installer\" --migrate-from /source-fixture 2>&1";
my $installer_output = `$installer_command`;
is($? >> 8, 1, "installer rejects migration without required attestation");
like($installer_output, qr/--migrate-from requires --backup-restore-confirmed/,
  "installer reports its narrow migration attestation requirement");

done_testing();