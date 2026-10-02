#!/usr/bin/env perl
package MacHubMigration;
use strict;
use warnings;
use Cwd qw(abs_path);
use Digest::SHA qw(sha256_hex);
use File::Basename qw(dirname basename);
use File::Find ();
use File::Path qw(make_path);
use File::Spec;
use File::Temp qw(tempfile);
use Fcntl qw(:DEFAULT :flock);
use IO::Handle;
use POSIX ();

# Mac Hub live-state migration. This file intentionally uses Perl core modules
# so the read-only preflight does not depend on Node, npm, or a network.
my @STATE_PATHS = qw(
  .env.offline .nucleus .guardian-posse .guardian .spiderclaw
  .governed-nucleus-anchor hub-info.env
);
my @REBIND_KEYS = qw(
  NUCLEUS_CODEBOOK_PATH SPIDERCLAW_STATE_DIR SPIDERCLAW_KEYS_DIR
  NUCLEUS_CREDENTIALS_DIR GOVERNED_NUCLEUS_STATE_DIR GOVERNED_NUCLEUS_ANCHOR_DIR
  GP_LOG_DIR GP_INSTALLATION_RECEIPT_PATH
);
my $CONTROL_DIR = ".mac-hub-migration";

sub usage {
  return <<'HELP';
Usage:
  perl scripts/offline/migrate-mac-hub-state.pl --source OLD_ROOT --destination NEW_ROOT --expected-source-commit COMMIT
  perl scripts/offline/migrate-mac-hub-state.pl --source OLD_ROOT --destination NEW_ROOT --expected-source-commit COMMIT --apply --backup-restore-confirmed

Default mode is read-only preflight. Apply is macOS-only and requires an
operator attestation that an approved, consistent external PostgreSQL backup
was restored in isolation. This attestation is recorded as operator-provided,
not independently verified. PostgreSQL is never read, copied, changed, or
duplicated by this helper.

The expected commit identifies the destination checkout. The old source may be
an older or dirty checkout, or a non-Git installed runtime. Its Git HEAD is
recorded when available (otherwise "non-git-runtime"); old code is never
copied or executed. Its allowlisted state inventory is checked unchanged
throughout apply. Existing Nucleus Keychain identities are checked through
check-mac-nucleus-identities.mjs.
Read-only preflight may run while services are loaded and reports apply
blockers. Before apply services must already be unloaded; this tool never
stops them. The old root is retained intact for restore. Do not remove
.mac-hub-migration/NOT_READY by hand.
HELP
}

sub fail { die "ERROR: $_[0]\n"; }

sub usage_error { fail("$_[0]\n" . usage()); }

sub normalize_root {
  my ($input, $label) = @_;
  fail("$label root is required") unless defined $input && length $input;
  fail("$label root must be absolute") unless File::Spec->file_name_is_absolute($input);
  fail("$label root contains a newline") if $input =~ /[\r\n\0]/;
  fail("$label root contains unsafe traversal") if grep { $_ eq ".." || $_ eq "." } split m{/+}, $input;
  fail("$label root contains unsafe traversal") if grep { $_ eq ".." || $_ eq "." } File::Spec->splitdir($input);
  my $path = File::Spec->canonpath($input);
  my @parts = File::Spec->splitdir($path);
  my $walk = File::Spec->rootdir;
  for my $part (@parts) {
    next unless length $part;
    $walk = File::Spec->catdir($walk, $part);
    my @st = lstat($walk);
    fail("$label path has a symlink or missing component") if @st && -l _;
  }
  my $real = abs_path($path);
  fail("$label root does not exist or cannot be resolved") unless defined $real && -d $real;
  fail("$label root is not the exact non-symlink path supplied") unless $real eq $path;
  return $real;
}

sub check_private_root {
  my ($root, $label) = @_;
  my @st = lstat($root);
  fail("$label root is not owned by the invoking user") unless @st && $st[4] == $<;
  fail("$label root is group/world writable") if $st[2] & 0022;
}

sub within_downloads {
  my ($path) = @_;
  my $home = $ENV{HOME} // "";
  return 0 unless length $home;
  my $downloads = File::Spec->catdir($home, "Downloads");
  return $path eq $downloads || index($path, "$downloads/") == 0;
}

sub git_commit {
  my ($root) = @_;
  open my $fh, "-|", "git", "-C", $root, "rev-parse", "--quiet", "--verify", "HEAD^{commit}"
    or fail("cannot verify Git commit for a migration root");
  my $commit = <$fh>;
  close $fh or fail("Git commit verification failed");
  chomp $commit if defined $commit;
  fail("Git commit is unavailable") unless defined $commit && $commit =~ /\A[0-9a-f]{40,64}\z/i;
  return lc $commit;
}

sub source_git_identity {
  my ($root) = @_;
  return "non-git-runtime" unless -e File::Spec->catfile($root, ".git");
  my $pin = eval { git_commit($root) };
  return $pin if defined $pin && $pin =~ /\A[0-9a-f]{40,64}\z/i;
  return "unavailable";
}

sub source_git_tracked_state {
  my ($root) = @_;
  return "unavailable" unless -e File::Spec->catfile($root, ".git");
  return system("git", "-C", $root, "diff", "--quiet", "HEAD", "--") == 0 ? "clean" : "modified";
}

sub assert_clean_tracked_source {
  my ($root, $label) = @_;
  system("git", "-C", $root, "diff", "--quiet", "HEAD", "--") == 0
    or fail("$label tracked source has unstaged changes");
  system("git", "-C", $root, "diff", "--cached", "--quiet") == 0
    or fail("$label tracked source has staged changes");
}

sub assert_safe_tree {
  my ($path, $label) = @_;
  my @root = lstat($path);
  fail("$label contains an unsafe or missing path") unless @root;
  fail("$label contains a symlink") if -l _;
  fail("$label is not owned by the invoking user") unless $root[4] == $<;
  fail("$label is hard-linked") if -f _ && $root[3] > 1;
  fail("$label is a special file") if !-d _ && !-f _;
  my $bad;
  File::Find::find({ no_chdir => 1, follow => 0, wanted => sub {
    my @st = lstat($File::Find::name);
    if (!@st || -l _ || $st[4] != $<) { $bad = "symlink, unreadable entry, or foreign owner"; $File::Find::prune = 1; return; }
    if (-f _ && $st[3] > 1) { $bad = "hard-linked file"; $File::Find::prune = 1; return; }
    if (-d _ && ($st[2] & 0022)) { $bad = "group/world-writable directory"; $File::Find::prune = 1; return; }
    if (!-d _ && !-f _) { $bad = "special file"; $File::Find::prune = 1; return; }
  }}, $path) if -d _;
  fail("$label contains $bad") if defined $bad;
}

sub sha_file {
  my ($path) = @_;
  open my $fh, "<", $path or fail("cannot read a migration input");
  binmode $fh;
  my $sha = Digest::SHA->new(256);
  $sha->addfile($fh);
  close $fh;
  return $sha->hexdigest;
}

sub dotenv_paths {
  my ($root) = @_;
  my $env = File::Spec->catfile($root, ".env.offline");
  return {} unless -f $env;
  open my $fh, "<", $env or fail("cannot read .env.offline path configuration");
  my %known = map { $_ => 1 } @REBIND_KEYS;
  my %values;
  while (my $line = <$fh>) {
    next unless $line =~ /\A([A-Z][A-Z0-9_]*)=(.*?)(?:\r?\n)?\z/s && $known{$1};
    my ($key, $value) = ($1, $2);
    $value =~ s/\r?\n\z//;
    if ($value =~ /\A(["'])(.*)\1\z/s) { $value = $2; }
    fail("ambiguous duplicate root-relative path configuration") if exists $values{$key};
    $values{$key} = $value;
  }
  close $fh;
  return \%values;
}

sub inventory_paths {
  my ($source) = @_;
  my %candidate = map { $_ => 1 } @STATE_PATHS;
  my $paths = dotenv_paths($source);
  for my $key (@REBIND_KEYS) {
    for my $value ($paths->{$key}, $ENV{$key}) {
      next unless defined $value && index($value, "$source/") == 0;
      my $relative = substr($value, length($source) + 1);
      fail("unsafe root-relative path setting")
        if !length($relative) || grep { $_ eq "." || $_ eq ".." } File::Spec->splitdir($relative);
      $candidate{$relative} = 1 if -e File::Spec->catfile($source, $relative);
    }
  }
  my @ordered = sort { length($a) <=> length($b) || $a cmp $b } keys %candidate;
  my @selected;
  for my $relative (@ordered) {
    next unless -e File::Spec->catfile($source, $relative) || -l File::Spec->catfile($source, $relative);
    next if grep { $relative eq $_ || index($relative, "$_/") == 0 } @selected;
    push @selected, $relative;
  }
  return @selected;
}

sub ensure_private_stage_parent {
  my ($stage, $relative) = @_;
  my $parent_rel = dirname($relative);
  return if $parent_rel eq "." || $parent_rel eq "";
  my $parent = File::Spec->catdir($stage, $parent_rel);
  make_path($parent, { mode => 0700 }) unless -d $parent;
  chmod 0700, $parent or fail("cannot secure migration staging parent");
}

sub assert_target_parent_safe {
  my ($dest, $relative) = @_;
  my $parent_rel = dirname($relative);
  return if $parent_rel eq "." || $parent_rel eq "";
  my $parent = $dest;
  for my $segment (File::Spec->splitdir($parent_rel)) {
    next unless length $segment;
    $parent = File::Spec->catdir($parent, $segment);
    next unless -e $parent || -l $parent;
    my @st = lstat($parent);
    fail("destination state parent is a symlink or not a directory")
      unless @st && !-l _ && -d _;
    fail("destination state parent is not caller-owned") unless $st[4] == $<;
    fail("destination state parent is group/world writable") if $st[2] & 0022;
  }
}

sub tree_digest {
  my ($root) = @_;
  my @rows;
  File::Find::find({ no_chdir => 1, follow => 0, wanted => sub {
    my $p = $File::Find::name;
    return if $p eq $root;
    my $rel = File::Spec->abs2rel($p, $root);
    my @st = lstat($p);
    push @rows, [$rel, -d _ ? "D" : "F", -f _ ? sha_file($p) : ""];
  }}, $root);
  my $combined = "";
  for my $row (sort { $a->[0] cmp $b->[0] } @rows) {
    my ($rel, $kind, $hash) = @$row;
    $combined .= join("\0", $rel, $kind, $hash) . "\0";
  }
  return sha256_hex($combined);
}

sub source_snapshot {
  my ($source) = @_;
  my @rows;
  for my $relative (inventory_paths($source)) {
    my $path = File::Spec->catfile($source, $relative);
    assert_safe_tree($path, "source state");
    push @rows, "$relative\0" . (-d $path ? "D" : "F") . "\0" .
      (-d $path ? tree_digest($path) : sha_file($path));
  }
  return sha256_hex(join("\0", sort @rows));
}

sub byte_equal {
  my ($a, $b) = @_;
  return 0 unless -e $a && -e $b;
  if (-f $a && -f $b) { return sha_file($a) eq sha_file($b); }
  return 0 unless -d $a && -d $b;
  return tree_digest($a) eq tree_digest($b);
}

sub copy_tree_private {
  my ($src, $dst) = @_;
  my @st = lstat($src);
  fail("migration source disappeared during staging") unless @st;
  fail("migration source changed to a symlink") if -l _;
  if (-d _) {
    mkdir($dst, 0700) or fail("cannot create private migration staging directory");
    opendir my $dh, $src or fail("cannot read migration source directory");
    my @children = grep { $_ ne "." && $_ ne ".." } readdir $dh;
    closedir $dh;
    for my $child (@children) {
      copy_tree_private(File::Spec->catfile($src, $child), File::Spec->catfile($dst, $child));
    }
    chmod 0700, $dst or fail("cannot secure migration staging directory");
  } elsif (-f _) {
    fail("migration source contains a hard link") if $st[3] > 1;
    sysopen my $in, $src, O_RDONLY or fail("cannot read migration source file");
    sysopen my $out, $dst, O_WRONLY | O_CREAT | O_EXCL, 0600 or fail("cannot create private migration staging file");
    binmode $in; binmode $out;
    while (1) {
      my $read = sysread($in, my $buf, 65536);
      fail("cannot read migration source file") unless defined $read;
      last if $read == 0;
      my $offset = 0;
      while ($offset < $read) {
        my $written = syswrite($out, $buf, $read - $offset, $offset);
        fail("cannot write private migration staging file") unless defined $written && $written > 0;
        $offset += $written;
      }
    }
    $out->sync or fail("cannot durably flush staged migration file");
    close $in; close $out;
    chmod 0600, $dst or fail("cannot secure staged migration file");
  } else {
    fail("migration source contains a special file");
  }
}

sub rebase_env {
  my ($source_root, $destination, $staged) = @_;
  my $env_file = File::Spec->catfile($source_root, ".env.offline");
  open my $in, "<", $env_file or fail("cannot read .env.offline");
  binmode $in;
  open my $out, ">", $staged or fail("cannot stage .env.offline");
  binmode $out;
  chmod 0600, $staged or fail("cannot secure staged .env.offline");
  my %known = map { $_ => 1 } @REBIND_KEYS;
  while (my $line = <$in>) {
    my $ending = "";
    $ending = $1 if $line =~ s/(\r?\n)\z//;
    if ($line =~ /\A([A-Z][A-Z0-9_]*)=(.*)\z/s && $known{$1}) {
      my ($key, $value) = ($1, $2);
      my ($quote, $bare) = ("", $value);
      if ($bare =~ /\A(["'])(.*)\1\z/s) { ($quote, $bare) = ($1, $2); }
      if (index($bare, "$source_root/") == 0) {
        $bare = $destination . substr($bare, length($source_root));
        $line = "$key=$quote$bare$quote";
      }
    }
    print {$out} $line, $ending or fail("cannot write staged .env.offline");
  }
  $out->sync or fail("cannot durably flush staged .env.offline");
  close $in; close $out;
}

sub append_journal {
  my ($path, $event) = @_;
  sysopen my $fh, $path, O_WRONLY | O_CREAT | O_APPEND, 0600
    or fail("cannot write private migration progress journal");
  print {$fh} "$event\n" or fail("cannot write private migration progress journal");
  $fh->sync or fail("cannot durably flush migration progress journal");
  close $fh;
  chmod 0600, $path or fail("cannot secure migration progress journal");
}

sub sync_directory {
  my ($path) = @_;
  open my $dir, "<", $path or fail("cannot open migration directory for durable flush");
  $dir->sync or fail("cannot durably flush migration directory");
  close $dir;
}

sub sync_directory_chain {
  my ($path, $root) = @_;
  my $current = $path;
  while (1) {
    sync_directory($current);
    last if $current eq $root;
    fail("migration directory escaped destination root") unless index($current, "$root/") == 0;
    my $parent = dirname($current);
    fail("migration directory parent did not advance") if $parent eq $current;
    $current = $parent;
  }
}

sub sync_tree_directories {
  my ($root) = @_;
  my @directories;
  File::Find::find({ no_chdir => 1, follow => 0, wanted => sub {
    my @st = lstat($File::Find::name);
    push @directories, $File::Find::name if @st && -d _;
  }}, $root);
  for my $directory (sort { length($b) <=> length($a) } @directories) {
    sync_directory($directory);
  }
}

sub write_atomic_private {
  my ($path, $text) = @_;
  my $tmp = "$path.tmp.$$";
  sysopen my $fh, $tmp, O_WRONLY | O_CREAT | O_EXCL, 0600
    or fail("cannot create private migration marker");
  print {$fh} $text or fail("cannot write private migration marker");
  $fh->sync or fail("cannot durably flush migration marker");
  close $fh;
  rename($tmp, $path) or fail("cannot atomically publish private migration marker");
  chmod 0600, $path or fail("cannot secure private migration marker");
  sync_directory(dirname($path));
}

sub check_host_state {
  my ($source, $destination, $apply) = @_;
  if ($^O ne "darwin") {
    fail("apply is supported only on Darwin") if $apply;
    print "Preflight note: apply-only Darwin, Keychain, launchd, and port checks were not run on this host.\n";
    return;
  }
  for my $label ("com.guardianposse.hub", "com.guardianposse.tray") {
    my $loaded = 0;
    for (1 .. ($apply ? 5 : 1)) {
      open my $list, "-|", "/bin/launchctl", "list"
        or fail("could not verify the current launchd service list");
      while (my $line = <$list>) {
        $loaded = 1 if $line =~ /\Q$label\E\s*$/;
      }
      close $list or fail("could not verify the current launchd service list");
      last unless $loaded;
      sleep 1;
    }
    if ($loaded) {
      fail("Hub and tray launchd services must already be fully unloaded; this helper will not stop them")
        if $apply;
      print "Preflight note: $label is loaded; apply requires it to be fully unloaded.\n";
    }
  }
  my $checker = File::Spec->catfile($destination, "scripts/offline/check-mac-nucleus-identities.mjs");
  my $configured = dotenv_paths($source)->{NUCLEUS_CREDENTIALS_DIR};
  my $environment_configured = $ENV{NUCLEUS_CREDENTIALS_DIR};
  if (defined $configured && length $configured && defined $environment_configured && length $environment_configured) {
    my $env_compare = $environment_configured;
    my $file_compare = $configured;
    $env_compare = $destination . substr($env_compare, length($source))
      if index($env_compare, "$source/") == 0;
    $file_compare = $destination . substr($file_compare, length($source))
      if index($file_compare, "$source/") == 0;
    fail("Nucleus credential custody configuration sources disagree")
      unless $env_compare eq $file_compare;
  }
  $configured = $environment_configured if defined $environment_configured && length $environment_configured;
  my $credentials = defined $configured && length $configured
    ? $configured : File::Spec->catdir($source, ".nucleus/credentials");
  $credentials = normalize_root($credentials, "Nucleus credential custody");
  assert_safe_tree($credentials, "Nucleus credential custody");
  my $identity_ok = -f $checker && system("env", "NUCLEUS_CREDENTIALS_DIR=$credentials",
    "node", $checker) == 0;
  fail("existing Mac Keychain role bindings must be verified before migration")
    if !$identity_ok && $apply;
  print "Preflight note: existing Mac Keychain role bindings did not verify; apply is blocked.\n"
    unless $identity_ok;
  my $port_check = File::Spec->catfile($destination, "scripts/offline/check-hub-port-collisions.sh");
  my $ports_clear = system("bash", $port_check, "--env-file", File::Spec->catfile($source, ".env.offline"), "--local-config-only") == 0;
  fail("configured Mac Hub ports are occupied; no service was stopped")
    if !$ports_clear && $apply;
  print "Preflight note: one or more configured ports are occupied; apply is blocked.\n"
    unless $ports_clear;
}

sub audit_arguments {
  my ($source_arg, $dest_arg, $expected, $apply, $attest) = @_;
  usage_error("--expected-source-commit must be an exact hexadecimal Git commit") unless defined $expected && $expected =~ /\A[0-9a-f]{40,64}\z/i;
  my $source = normalize_root($source_arg, "source");
  my $dest = normalize_root($dest_arg, "destination");
  fail("source and destination must be different roots") if $source eq $dest;
  fail("destination cannot be inside the retained source root") if index($dest, "$source/") == 0;
  fail("source cannot be inside destination") if index($source, "$dest/") == 0;
  fail("source must be outside Downloads; use a fresh full source checkout elsewhere") if within_downloads($source) || within_downloads($dest);
  check_private_root($source, "source");
  check_private_root($dest, "destination");
  fail("destination checkout does not match --expected-source-commit") unless git_commit($dest) eq lc $expected;
  assert_clean_tracked_source($dest, "destination");
  my $source_commit = source_git_identity($source);
  my $source_code_state = source_git_tracked_state($source);
  for my $relative (inventory_paths($source)) {
    my $item = File::Spec->catfile($source, $relative);
    next unless -e $item || -l $item;
    assert_safe_tree($item, $relative);
    my $target_item = File::Spec->catfile($dest, $relative);
    assert_target_parent_safe($dest, $relative);
    my $marker = File::Spec->catfile($dest, $CONTROL_DIR, "NOT_READY");
    if ((-e $target_item || -l $target_item) && !-e $marker) {
      my $receipt = File::Spec->catfile($dest, $CONTROL_DIR, "receipt.txt");
      if (-f $receipt) {
        open my $rf, "<", $receipt or fail("cannot read prior migration receipt");
        local $/; my $previous = <$rf>; close $rf;
        next if $previous =~ /\Astatus=COMPLETE\nsource_git_identity=(?:[0-9a-f]{40,64}|non-git-runtime|unavailable)\nsource_git_tracked_state=(?:clean|modified|unavailable)\nsource_state_sha256=[0-9a-f]{64}\ndestination_commit=\Q$expected\E\n/s;
      }
      fail("destination state collision at $relative; existing state will not be overwritten");
    }
  }
  if ($apply) {
    usage_error("--backup-restore-confirmed is required with --apply") unless $attest;
  } elsif ($attest) {
    usage_error("--backup-restore-confirmed is accepted only with --apply");
  }
  check_host_state($source, $dest, $apply);
  return ($source, $dest, $source_commit, $source_code_state);
}

sub verify_completed_migration {
  my ($source, $dest, $expected) = @_;
  my $control = File::Spec->catdir($dest, $CONTROL_DIR);
  my $receipt = File::Spec->catfile($control, "receipt.txt");
  return 0 unless -f $receipt && !-e File::Spec->catfile($control, "NOT_READY");
  open my $rf, "<", $receipt or fail("cannot read prior migration receipt");
  my $contents;
  { local $/; $contents = <$rf>; }
  close $rf;
  return 0 unless $contents =~ /\Astatus=COMPLETE\nsource_git_identity=(?:[0-9a-f]{40,64}|non-git-runtime|unavailable)\nsource_git_tracked_state=(?:clean|modified|unavailable)\nsource_state_sha256=([0-9a-f]{64})\ndestination_commit=\Q$expected\E\n/s;
  my $completed_source_state = $1;
  return 0 unless source_snapshot($source) eq $completed_source_state;
  for my $relative (inventory_paths($source)) {
    my $src = File::Spec->catfile($source, $relative);
    my $dst = File::Spec->catfile($dest, $relative);
    assert_safe_tree($src, "source state") if -e $src;
    assert_target_parent_safe($dest, $relative);
    if (!-e $src) {
      fail("completed migration state inventory changed at $relative") if -e $dst;
      next;
    }
    assert_safe_tree($dst, "completed destination state");
    if ($relative eq ".env.offline") {
      my ($tmp, $temp_path) = tempfile("env-check-XXXXXX", DIR => $control, UNLINK => 1);
      close $tmp;
      rebase_env($source, $dest, $temp_path);
      fail("completed migration state differs at $relative") unless -f $dst && sha_file($dst) eq sha_file($temp_path);
    } else {
      fail("completed migration state differs at $relative") unless byte_equal($src, $dst);
    }
  }
  return 1;
}

sub apply_migration {
  my ($source, $dest, $expected, $test_hooks) = @_;
  fail("destination checkout does not match --expected-source-commit") unless git_commit($dest) eq lc $expected;
  assert_clean_tracked_source($dest, "destination");
  my $source_state_before = source_snapshot($source);
  my $source_git = source_git_identity($source);
  my $source_git_state = source_git_tracked_state($source);
  my $control = File::Spec->catdir($dest, $CONTROL_DIR);
  my $marker = File::Spec->catfile($control, "NOT_READY");
  my $journal = File::Spec->catfile($control, "progress.log");
  my $receipt = File::Spec->catfile($control, "receipt.txt");
  return 0 if verify_completed_migration($source, $dest, $expected);
  fail("prior migration receipt does not match the current source state or destination pin")
    if -f $receipt && !-e $marker;
  if (-d $control || -e $control) {
    fail("migration control path is unsafe") if -l $control || !-d $control;
    my @st = lstat($control);
    fail("migration control path is not private and caller-owned") unless $st[4] == $< && ($st[2] & 0777) == 0700;
  } else {
    mkdir($control, 0700) or fail("cannot create private migration state directory");
    sync_directory($dest);
  }
  sysopen my $lock, File::Spec->catfile($control, "apply.lock"), O_WRONLY | O_CREAT, 0600
    or fail("cannot create private migration lock");
  flock($lock, LOCK_EX | LOCK_NB) or fail("another migration apply is already in progress");
  chmod 0600, File::Spec->catfile($control, "apply.lock")
    or fail("cannot secure private migration lock");
  if (-e $marker) {
    open my $mf, "<", $marker or fail("cannot read incomplete migration marker");
    my $contents = <$mf> // ""; close $mf;
    my ($recorded_source_git, $recorded_source_state, $recorded_state_digest, $recorded_destination);
    if ($contents =~ /\Asource=\Q$source\E\ndestination=\Q$dest\E\nsource_git_identity=(non-git-runtime|unavailable|[0-9a-f]{40,64})\nsource_git_tracked_state=(clean|modified|unavailable)\nsource_state_sha256=([0-9a-f]{64})\ndestination_commit=([0-9a-f]{40,64})\n\z/) {
      ($recorded_source_git, $recorded_source_state, $recorded_state_digest, $recorded_destination) = ($1, $2, $3, $4);
    }
    fail("incomplete migration belongs to a different source or destination pin")
      unless defined $recorded_destination && $recorded_destination eq lc $expected;
    fail("source state changed since the interrupted migration; NOT_READY remains")
      unless $recorded_state_digest eq $source_state_before;
    $source_git = $recorded_source_git;
    $source_git_state = $recorded_source_state;
  } else {
    write_atomic_private($marker, "source=$source\ndestination=$dest\nsource_git_identity=$source_git\nsource_git_tracked_state=$source_git_state\nsource_state_sha256=$source_state_before\ndestination_commit=$expected\n");
    append_journal($journal, "status=NOT_READY started source_git_identity=$source_git destination_commit=$expected");
  }
  my $stage = File::Spec->catdir($control, "staging");
  if (-e $stage) {
    fail("migration staging path is unsafe") if -l $stage || !-d $stage;
    my @st = lstat($stage);
    fail("migration staging path is not private and caller-owned") unless $st[4] == $< && ($st[2] & 0777) == 0700;
    # This is the helper's own uncommitted stage; the intact old root remains
    # the restore source. A retry reconstructs staging from that source.
    system("rm", "-rf", "--", $stage) == 0 or fail("cannot safely reset incomplete private staging");
  }
  mkdir($stage, 0700) or fail("cannot create private migration staging directory");
  sync_directory($control);
  for my $relative (inventory_paths($source)) {
    my $source_item = File::Spec->catfile($source, $relative);
    next unless -e $source_item;
    my $target_item = File::Spec->catfile($dest, $relative);
    assert_target_parent_safe($dest, $relative);
    my $staged_item = File::Spec->catfile($stage, $relative);
    ensure_private_stage_parent($stage, $relative);
    if ($relative eq ".env.offline") {
      rebase_env($source, $dest, $staged_item);
    } else {
      copy_tree_private($source_item, $staged_item);
    }
  }
  sync_tree_directories($stage);
  sync_directory($control);
  $test_hooks->{after_stage}->() if ref($test_hooks) eq "HASH" && ref($test_hooks->{after_stage}) eq "CODE";
  for my $relative (inventory_paths($source)) {
    my $source_item = File::Spec->catfile($source, $relative);
    next unless -e $source_item;
    my $target_item = File::Spec->catfile($dest, $relative);
    assert_target_parent_safe($dest, $relative);
    my $staged_item = File::Spec->catfile($stage, $relative);
    my $target_parent = File::Spec->catdir($dest, dirname($relative));
    if (!-d $target_parent) {
      make_path($target_parent, { mode => 0700 });
      chmod 0700, $target_parent or fail("cannot secure destination state parent");
      sync_directory_chain($target_parent, $dest);
    }
    if (-e $target_item || -l $target_item) {
      assert_safe_tree($target_item, "existing destination state");
      fail("destination state collision at $relative") unless byte_equal($target_item, $staged_item);
      append_journal($journal, "status=resume-match path=$relative");
      next;
    }
    rename($staged_item, $target_item) or fail("cannot atomically publish state path $relative");
    sync_directory($target_parent);
    append_journal($journal, "status=published path=$relative");
  }
  fail("old source state changed during migration; NOT_READY remains")
    unless source_snapshot($source) eq $source_state_before;
  fail("destination tracked source changed during migration; NOT_READY remains")
    unless git_commit($dest) eq lc $expected;
  assert_clean_tracked_source($dest, "destination");
  system("rm", "-rf", "--", $stage) == 0 or fail("cannot remove completed private staging");
  my $receipt_text = "status=COMPLETE\nsource_git_identity=$source_git\nsource_git_tracked_state=$source_git_state\nsource_state_sha256=$source_state_before\ndestination_commit=$expected\nstate_paths=" .
    join(",", inventory_paths($source)) .
    "\npostgres=OPERATOR_ATTESTED_APPROVED_CONSISTENT_BACKUP_AND_ISOLATED_RESTORE; NOT_INDEPENDENTLY_VERIFIED; UNTOUCHED\nkey_rotation=NONE\n";
  write_atomic_private($receipt, $receipt_text);
  append_journal($journal, "status=COMPLETE source_git_identity=$source_git destination_commit=$expected postgres=operator-attested-not-independently-verified");
  unlink($marker) or fail("cannot clear completed migration marker");
  sync_directory($control);
  return 1;
}

sub run_cli {
  my @argv = @_;
  my ($source, $dest, $expected, $apply, $attest, $help) = (undef, undef, undef, 0, 0, 0);
  while (@argv) {
    my $arg = shift @argv;
    if ($arg eq "--source" || $arg eq "--destination" || $arg eq "--expected-source-commit") {
      usage_error("$arg requires a value") unless @argv && length $argv[0];
      my $value = shift @argv;
      $source = $value if $arg eq "--source";
      $dest = $value if $arg eq "--destination";
      $expected = $value if $arg eq "--expected-source-commit";
    } elsif ($arg eq "--apply") { $apply = 1; }
    elsif ($arg eq "--backup-restore-confirmed") { $attest = 1; }
    elsif ($arg eq "--help" || $arg eq "-h") { $help = 1; }
    else { usage_error("unsupported option '$arg'"); }
  }
  if ($help) { print usage(); return 0; }
  usage_error("--backup-restore-confirmed is required with --apply") if $apply && !$attest;
  usage_error("--backup-restore-confirmed requires --apply") if !$apply && $attest;
  my ($src, $dst, $source_git, $source_git_state) =
    audit_arguments($source, $dest, $expected, $apply, $attest);
  if (!$apply) {
    print "Read-only preflight completed; no state was copied and no service was stopped.\n";
    print "Observed old-source Git identity: $source_git; tracked source state: $source_git_state (observation only; old code is not copied or trusted).\n";
    print "Expected destination Git pin: " . lc($expected) . ".\n";
    print "Apply only after independent backup and isolated restore; operator attestation is not proof.\n";
    return 0;
  }
  my $changed = apply_migration($src, $dst, lc $expected);
  print $changed ? "Migration completed; old root retained; receipt is operator-attested only.\n"
                 : "Migration already complete for this exact source pin; no changes made.\n";
  return 0;
}

unless (caller) {
  my $ok = eval { exit run_cli(@ARGV); 1 };
  if (!$ok) {
    my $error = $@ || "migration failed\n";
    # No env values or operational file contents are ever emitted.
    print STDERR $error;
    exit 1;
  }
}

1;