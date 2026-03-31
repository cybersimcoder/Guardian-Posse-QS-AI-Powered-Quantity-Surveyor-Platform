import { Link } from "wouter";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function Home() {
  const tools = [
    {
      id: "vfd-sizer",
      name: "VFD / Drive Sizer",
      description: "Size a variable frequency drive based on load type and environmental derating (altitude/temperature).",
      route: "/vfd-sizer"
    },
    {
      id: "motor-load",
      name: "Motor & Load Calculator",
      description: "Calculate required torque and motor power for conveyors, fans, pumps, and linear actuators.",
      route: "/motor-load"
    },
    {
      id: "inertia",
      name: "Moment of Inertia / Servo",
      description: "Compute inertia for common geometries and check servo inertia mismatch ratios.",
      route: "/inertia"
    },
    {
      id: "braking-resistor",
      name: "Braking Resistor Sizer",
      description: "Size dynamic braking resistors for rapid deceleration profiles based on stored kinetic energy.",
      route: "/braking-resistor"
    }
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div>
        <h1 className="text-4xl font-mono font-bold tracking-tight text-foreground mb-4 uppercase">Tool Directory</h1>
        <p className="text-muted-foreground text-lg border-l-2 border-primary pl-4 py-1">
          Precision engineering calculators for industrial automation. Brand-agnostic physics, no guesses.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {tools.map(tool => (
          <Link key={tool.id} href={tool.route} className="block group">
            <Card className="h-full transition-all duration-200 border-border bg-card group-hover:border-primary group-hover:bg-card/80 cursor-pointer">
              <CardHeader>
                <CardTitle className="font-mono text-xl text-primary">{tool.name}</CardTitle>
                <CardDescription className="text-muted-foreground mt-2 leading-relaxed">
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
    </div>
  );
}
