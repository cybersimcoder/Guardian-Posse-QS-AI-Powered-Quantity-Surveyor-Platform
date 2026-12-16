)
agent.js: OK
apply-pi2-readiness.py: OK
README.md: OK
ssh: connect to host 192.168.1.142 port 22: Connection refused
/usr/bin/scp: Connection closed

Saving session...
...copying shared history...
...saving history...truncating history files...
...completed.
kojie@Kojies-MacBook-Pro ~ % >....                                                                                      

  if [ "$FP" != 'SHA256:rVUXf+oopeKGV1DH+fdeSj9jgSIbe2v13fhp4BFOBy0' ]; then
    printf '\nHOST FINGERPRINT MISMATCH — transfer blocked.\n'
    exit 1
  fi

  SSH_OPTS=(
    -o HostKeyAlgorithms=ssh-ed25519
    -o StrictHostKeyChecking=yes
    -o "UserKnownHostsFile=$STAGE/known_hosts"
    -o GlobalKnownHostsFile=/dev/null
    -o ConnectTimeout=10
  )

  /usr/bin/scp "${SSH_OPTS[@]}" -r "$STAGE" \
    pie2@192.168.1.142:/home/pie2/ || exit 1

  REMOTE="/home/pie2/${STAGE##*/}"
  printf '\nTransferred folder: %s\n' "$REMOTE"

  /usr/bin/ssh "${SSH_OPTS[@]}" pie2@192.168.1.142 \
    "cd '$REMOTE' &&
     printf '%s  %s\n' \
       14425d15ba654170bccd8e71d5df77f0ab254ac3e3d5f25efb024046ebf3743b apply-pi2-readiness.py \
       f9b4755e9e782f75f03da8c94b045aca8256f466ff9a122379a5fbe0ca3b9655 agent.js \
       | sha256sum -c - &&
     python3 -I apply-pi2-readiness.py --candidate agent.js \
       --expected-sha256 f9b4755e9e782f75f03da8c94b045aca8256f466ff9a122379a5fbe0ca3b9655"
)
agent.js: OK
apply-pi2-readiness.py: OK
README.md: OK
pie2@192.168.1.142's password: 
apply-pi2-readiness.py                                                                100% 7318    36.2KB/s   00:00    
README.md                                                                             100% 6159   593.6KB/s   00:00    
agent.js                                                                              100%   15KB   1.7MB/s   00:00    
known_hosts                                                                           100%  154     9.2KB/s   00:00    

Transferred folder: /home/pie2/gp-pi2-readiness.hX2Tts
pie2@192.168.1.142's password: 
apply-pi2-readiness.py: OK
agent.js: OK
{
  "status": "CHECKED_NOT_APPLIED",
  "profile": "readiness-only",
  "candidateSha256": "f9b4755e9e782f75f03da8c94b045aca8256f466ff9a122379a5fbe0ca3b9655",
  "serviceStarted": false,
  "activePentestReady": false,
  "signature": "NOT_PROVIDED"
}
