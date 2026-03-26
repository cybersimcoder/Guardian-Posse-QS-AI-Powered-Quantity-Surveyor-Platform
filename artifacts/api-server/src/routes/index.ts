import { Router, type IRouter } from "express";
import healthRouter from "./health";
import projectsRouter from "./projects";
import storageRouter from "./storage";
import marssimRouter from "./marssim";
import photosRouter from "./photos";
import reportsRouter from "./reports";
import documentsRouter from "./documents";
import contractRouter from "./contract";
import leadsRouter from "./leads";
import stripeRouter from "./stripe";
import authRouter from "./auth";
import worldsocialRouter from "./worldsocial";
import intakeRouter from "./intake";
import siteBriefRouter from "./site-brief";
import chatRouter from "./chat";
import alaraRouter from "./alara";

const router: IRouter = Router();

router.use(healthRouter);
router.use(projectsRouter);
router.use(storageRouter);
router.use(marssimRouter);
router.use(alaraRouter);
router.use(photosRouter);
router.use(reportsRouter);
router.use(documentsRouter);
router.use(contractRouter);
router.use(leadsRouter);
router.use(stripeRouter);
router.use(authRouter);
router.use(worldsocialRouter);
router.use(intakeRouter);
router.use(siteBriefRouter);
router.use(chatRouter);

export default router;
