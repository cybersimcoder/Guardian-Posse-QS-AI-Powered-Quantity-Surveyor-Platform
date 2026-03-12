import { Router, type IRouter } from "express";
import healthRouter from "./health";
import projectsRouter from "./projects";
import storageRouter from "./storage";
import marssimRouter from "./marssim";
import photosRouter from "./photos";

const router: IRouter = Router();

router.use(healthRouter);
router.use(projectsRouter);
router.use(storageRouter);
router.use(marssimRouter);
router.use(photosRouter);

export default router;
