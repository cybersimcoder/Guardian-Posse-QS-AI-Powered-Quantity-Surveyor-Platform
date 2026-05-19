
'use client';

import { useVersionCheck } from '@/hooks/use-version-check';
import { Button } from '@/components/ui/button';
import { AlertCircle, X, RefreshCw } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export default function VersionUpdateBanner() {
  const { hasUpdate, dismissUpdate, reloadApp } = useVersionCheck();

  return (
    <AnimatePresence>
      {hasUpdate && (
        <motion.div
          initial={{ y: -100, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -100, opacity: 0 }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
          className="fixed top-0 left-0 right-0 z-[100] bg-gradient-to-r from-blue-600 via-blue-500 to-indigo-600 text-white shadow-lg border-b-4 border-blue-400"
        >
          <div className="container mx-auto px-4 py-3">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 flex-1">
                <motion.div
                  animate={{ 
                    scale: [1, 1.2, 1],
                    rotate: [0, 10, -10, 0]
                  }}
                  transition={{ 
                    duration: 0.5, 
                    repeat: Infinity, 
                    repeatDelay: 2 
                  }}
                >
                  <AlertCircle className="h-6 w-6 flex-shrink-0" />
                </motion.div>
                <div className="flex-1">
                  <p className="font-semibold text-sm md:text-base">
                    🎉 New Update Available!
                  </p>
                  <p className="text-xs md:text-sm text-blue-100">
                    A new version of the app has been deployed. Refresh to get the latest features and improvements.
                  </p>
                </div>
              </div>
              
              <div className="flex items-center gap-2">
                <Button
                  onClick={reloadApp}
                  size="sm"
                  className="bg-white text-blue-600 hover:bg-blue-50 font-semibold shadow-md"
                >
                  <RefreshCw className="h-4 w-4 mr-2" />
                  Refresh Now
                </Button>
                <Button
                  onClick={dismissUpdate}
                  size="sm"
                  variant="ghost"
                  className="text-white hover:bg-white/20"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
