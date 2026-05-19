
'use client';

import { useState } from 'react';
import { signIn } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AlertCircle, Clock, Users } from 'lucide-react';
import Link from 'next/link';

export default function SignInPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSignIn = async (email: string, password: string) => {
    try {
      setLoading(true);
      setError('');
      
      const result = await signIn('credentials', {
        email,
        password,
        redirect: false,
      });

      if (result?.error) {
        setError('Invalid credentials');
      } else {
        router.replace('/');
      }
    } catch (error) {
      setError('An error occurred');
    } finally {
      setLoading(false);
    }
  };

  const handleSignUp = async (name: string, email: string, password: string, role: string) => {
    try {
      setLoading(true);
      setError('');

      const response = await fetch('/api/signup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name, email, password, role }),
      });

      const data = await response.json();

      if (response.ok) {
        // Automatically sign in after successful signup
        await handleSignIn(email, password);
      } else {
        setError(data.error || 'Failed to create account');
      }
    } catch (error) {
      setError('An error occurred');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="flex justify-center mb-4">
            <div className="bg-white/20 p-3 rounded-full">
              <Clock className="h-8 w-8 text-white" />
            </div>
          </div>
          <h1 className="text-3xl font-bold text-white mb-2">MPS Time Tracker</h1>
          <p className="text-purple-100">Professional time tracking solution</p>
        </div>

        <Card className="charcoal-gradient">
          <CardContent className="p-6">
            <Tabs defaultValue="signin" className="w-full">
              <TabsList className="grid w-full grid-cols-2 mb-6 bg-white/20">
                <TabsTrigger value="signin" className="text-white data-[state=active]:bg-white data-[state=active]:text-purple-700">
                  Sign In
                </TabsTrigger>
                <TabsTrigger value="signup" className="text-white data-[state=active]:bg-white data-[state=active]:text-purple-700">
                  Sign Up
                </TabsTrigger>
              </TabsList>

              <TabsContent value="signin">
                <SignInForm onSubmit={handleSignIn} loading={loading} error={error} />
              </TabsContent>

              <TabsContent value="signup">
                <SignUpForm onSubmit={handleSignUp} loading={loading} error={error} />
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function SignInForm({ onSubmit, loading, error }: {
  onSubmit: (email: string, password: string) => void;
  loading: boolean;
  error: string;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(email, password);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="signin-email" className="text-white">Email</Label>
        <Input
          id="signin-email"
          type="email"
          placeholder="Enter your email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className="bg-white/20 border-white/30 text-white placeholder:text-purple-200"
        />
      </div>
      
      <div className="space-y-2">
        <Label htmlFor="signin-password" className="text-white">Password</Label>
        <Input
          id="signin-password"
          type="password"
          placeholder="Enter your password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          className="bg-white/20 border-white/30 text-white placeholder:text-purple-200"
        />
      </div>

      {error && (
        <div className="flex items-center space-x-2 text-red-300 text-sm">
          <AlertCircle className="h-4 w-4" />
          <span>{error}</span>
        </div>
      )}

      <Button
        type="submit"
        className="w-full bg-white text-purple-700 hover:bg-purple-50"
        disabled={loading}
      >
        {loading ? 'Signing in...' : 'Sign In'}
      </Button>

      <div className="text-center">
        <Link href="/auth/reset-password" className="text-purple-200 text-sm hover:text-white">
          Forgot your password?
        </Link>
      </div>
    </form>
  );
}

function SignUpForm({ onSubmit, loading, error }: {
  onSubmit: (name: string, email: string, password: string, role: string) => void;
  loading: boolean;
  error: string;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('employee');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(name, email, password, role);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="signup-name" className="text-white">Full Name</Label>
        <Input
          id="signup-name"
          type="text"
          placeholder="Enter your full name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          className="bg-white/20 border-white/30 text-white placeholder:text-purple-200"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="signup-email" className="text-white">Email</Label>
        <Input
          id="signup-email"
          type="email"
          placeholder="Enter your email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className="bg-white/20 border-white/30 text-white placeholder:text-purple-200"
        />
      </div>
      
      <div className="space-y-2">
        <Label htmlFor="signup-password" className="text-white">Password</Label>
        <Input
          id="signup-password"
          type="password"
          placeholder="Create a password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          className="bg-white/20 border-white/30 text-white placeholder:text-purple-200"
        />
      </div>

      <div className="space-y-2">
        <Label className="text-white">Account Type</Label>
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant={role === 'employee' ? 'default' : 'outline'}
            className={role === 'employee' ? 'bg-white text-purple-700' : 'bg-white/20 text-white border-white/30'}
            onClick={() => setRole('employee')}
          >
            <Users className="h-4 w-4 mr-2" />
            Employee
          </Button>
          <Button
            type="button"
            variant={role === 'admin' ? 'default' : 'outline'}
            className={role === 'admin' ? 'bg-white text-purple-700' : 'bg-white/20 text-white border-white/30'}
            onClick={() => setRole('admin')}
          >
            <Clock className="h-4 w-4 mr-2" />
            Admin
          </Button>
        </div>
      </div>

      {error && (
        <div className="flex items-center space-x-2 text-red-300 text-sm">
          <AlertCircle className="h-4 w-4" />
          <span>{error}</span>
        </div>
      )}

      <Button
        type="submit"
        className="w-full bg-white text-purple-700 hover:bg-purple-50"
        disabled={loading}
      >
        {loading ? 'Creating Account...' : 'Sign Up'}
      </Button>
    </form>
  );
}
