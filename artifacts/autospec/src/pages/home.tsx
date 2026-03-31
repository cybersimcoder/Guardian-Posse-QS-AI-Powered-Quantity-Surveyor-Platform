import { Link } from "wouter";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function Home() {
  const categories = [
    {
      title: "MOTION & DRIVES",
      tools: [
        {
          id: "vfd-sizer",
          name: "VFD / Drive Sizer",
          description: "Size a drive for any motor, any environment",
          route: "/vfd-sizer"
        },
        {
          id: "starter-selector",
          name: "Soft-Starter vs. VFD",
          description: "Which product fits: soft starter or full drive?",
          route: "/starter-selector"
        }
      ]
    },
    {
      title: "MECHANICAL LOADS",
      tools: [
        {
          id: "motor-load",
          name: "Motor & Load Calculator",
          description: "Torque and power for conveyors, fans, pumps, linear",
          route: "/motor-load"
        },
        {
          id: "inertia",
          name: "Moment of Inertia / Servo",
          description: "Check your servo match before you spec the motor",
          route: "/inertia"
        },
        {
          id: "braking-resistor",
          name: "Braking Resistor Sizer",
          description: "Stop the load fast — without blowing the drive",
          route: "/braking-resistor"
        }
      ]
    },
    {
      title: "ROBOTICS & MOTION",
      tools: [
        {
          id: "robot-joint",
          name: "Robot Joint Torque",
          description: "Gravity plus acceleration: what does that joint actually need?",
          route: "/robot-joint"
        },
        {
          id: "motion-profile",
          name: "Trapezoidal Motion Profile",
          description: "How long does the move take, really?",
          route: "/motion-profile"
        }
      ]
    },
    {
      title: "ELECTRICAL & POWER",
      tools: [
        {
          id: "power-factor",
          name: "Power Factor Correction",
          description: "Size the capacitor bank. Eliminate the utility penalty.",
          route: "/power-factor"
        },
        {
          id: "harmonic-thd",
          name: "Harmonic Distortion — IEEE 519",
          description: "VFD drive harmonics · TDD compliance check · reactor and multi-pulse mitigation",
          route: "/harmonic-thd"
        },
        {
          id: "panel-heat",
          name: "Panel / Enclosure Heat Dissipation",
          description: "Drive heat load · NEMA 12 enclosure sizing · AC unit BTU/hr spec",
          route: "/panel-heat"
        }
      ]
    },
    {
      title: "MOTION DYNAMICS",
      tools: [
        {
          id: "accel-time",
          name: "Acceleration / Deceleration Time",
          description: "NEMA WK² ramp formula · VFD Hz/s setting · kinetic energy stored",
          route: "/accel-time"
        }
      ]
    }
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-12">
      <div>
        <h1 className="text-4xl font-mono font-bold tracking-tight text-foreground mb-4 uppercase">Tool Directory</h1>
        <p className="text-muted-foreground text-lg border-l-2 border-primary pl-4 py-1 font-mono">
          Precision engineering calculators for industrial automation. Brand-agnostic physics, no guesses.
        </p>
      </div>

      <div className="space-y-12">
        {categories.map(category => (
          <section key={category.title}>
            <div className="flex items-center gap-4 mb-4">
              <h2 className="text-xl font-mono font-bold tracking-tight text-foreground uppercase">{category.title}</h2>
              <span className="bg-primary/10 text-primary text-xs font-mono px-2 py-1 rounded-full">{category.tools.length} TOOLS</span>
            </div>
            <hr className="border-border mb-6" />
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {category.tools.map(tool => (
                <Link key={tool.id} href={tool.route} className="block group">
                  <Card className="h-full transition-all duration-200 border-border bg-card group-hover:border-primary group-hover:bg-card/80 cursor-pointer flex flex-col justify-between">
                    <CardHeader>
                      <CardTitle className="font-mono text-lg text-primary">{tool.name}</CardTitle>
                      <CardDescription className="text-muted-foreground mt-2 leading-relaxed text-sm font-mono">
                        {tool.description}
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="text-xs font-mono text-muted-foreground flex items-center">
                        <span>LAUNCH_TOOL &gt;</span>
                        <span className="ml-2 opacity-0 group-hover:opacity-100 transition-opacity translate-x-[-10px] group-hover:translate-x-0 duration-200">_</span>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
