/* global jacobFindings */
const jacobElement = id => document.getElementById(id);
jacobElement("jacob-identity").addEventListener("click", async () => {
  try {
    const identity = await jacobFindings.identity();
    jacobElement("jacob-key").textContent = `${identity.publicKey}\nFingerprint: ${identity.fingerprint}\n${identity.scope}\nCopy only the BEGIN PUBLIC KEY through END PUBLIC KEY lines into the bridge.`;
  }
  catch (error) { jacobElement("jacob-key").textContent = error.message; }
});
jacobElement("jacob-receive").addEventListener("click", async () => {
  const button = jacobElement("jacob-receive");
  button.disabled = true;
  try {
    const result = await jacobFindings.receive({ api: jacobElement("jacob-api").value, handoffId: jacobElement("jacob-handoff").value.trim(), approved: jacobElement("jacob-approved").checked });
    jacobElement("jacob-result").textContent = JSON.stringify(result, null, 2);
    jacobElement("jacob-approved").checked = false;
  } catch (error) { jacobElement("jacob-result").textContent = `Acknowledgement unconfirmed: ${error.message}. Inspect the Hub's retained handoff record before retrying; a lost reply does not prove acknowledgement failed.`; }
  finally { button.disabled = false; }
});
