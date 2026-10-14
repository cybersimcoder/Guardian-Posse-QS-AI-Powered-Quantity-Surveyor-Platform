import { Router, type Request } from "express";
import { UpdateVaultResumeMetadataBody } from "@workspace/api-zod";
import { requireAuth } from "../middleware/security.js";
import { deleteVaultDocument, getVaultMetadata, updateVaultMetadata, vaultIdentity, VaultManagementError } from "../services/recruitingVaultManagement.js";

export function createVaultManagementRouter(ownerOf:(req:Request)=>string) {
  const router=Router();
  router.route("/recruiting/vault/resume/:source/:id/metadata")
    .get(requireAuth,async(req,res)=>{
      try {
        const owner=ownerOf(req);
        if (!owner) { res.status(401).json({error:"auth_required"}); return; }
        const identity=vaultIdentity(req.params.source,req.params.id);
        res.json({metadata:await getVaultMetadata(owner,identity.source,identity.id)});
      } catch(error) {
        res.status(error instanceof VaultManagementError ? error.status : 503).json({
          error:error instanceof VaultManagementError ? error.message : "Vault metadata unavailable."});
      }
    })
    .patch(requireAuth,async(req,res)=>{
      try {
        const owner=ownerOf(req);
        if (!owner) { res.status(401).json({error:"auth_required"}); return; }
        const identity=vaultIdentity(req.params.source,req.params.id);
        const input=UpdateVaultResumeMetadataBody.strict().safeParse(req.body);
        if (!input.success || !Object.keys(input.data).length ||
            (input.data.filename !== undefined && (!input.data.filename.trim() || /[\x00-\x1f/\\]/.test(input.data.filename)))) {
          res.status(400).json({error:"Provide a valid display name and/or notes."}); return;
        }
        res.json({metadata:await updateVaultMetadata(owner,identity.source,identity.id,input.data)});
      } catch(error) {
        res.status(error instanceof VaultManagementError ? error.status : 503).json({
          error:error instanceof VaultManagementError ? error.message : "Vault metadata was not saved."});
      }
    });
  router.delete("/recruiting/vault/resume/:source/:id",requireAuth,async(req,res)=>{
    try {
      const owner=ownerOf(req);
      if (!owner) { res.status(401).json({error:"auth_required"}); return; }
      const identity=vaultIdentity(req.params.source,req.params.id);
      res.json(await deleteVaultDocument(owner,identity.source,identity.id));
    } catch(error) {
      res.status(error instanceof VaultManagementError ? error.status : 503).json({
        error:error instanceof VaultManagementError ? error.message : "Vault document removal unavailable."});
    }
  });
  return router;
}
