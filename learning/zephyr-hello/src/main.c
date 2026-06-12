/*
 * Zephyr "hello world" + a second thread.
 *
 * The point of this example is to SEE what an RTOS actually does: run two
 * independent threads on a single CPU, scheduled for you. "main" is itself
 * just a thread; below it we start a second one ("worker"). They each sleep,
 * which hands the CPU to the other — that hand-off is the scheduler at work.
 *
 * Runs entirely in QEMU, no hardware:
 *     west build -b qemu_x86 learning/zephyr-hello
 *     west build -t run
 * Quit QEMU with:  Ctrl-a, then x
 */
#include <zephyr/kernel.h>

/* A thread needs its own stack and a priority. Both are fixed at build time. */
#define WORKER_STACK_SIZE 1024
#define WORKER_PRIORITY   5

K_THREAD_STACK_DEFINE(worker_stack, WORKER_STACK_SIZE);
static struct k_thread worker_data;

/* The worker just prints on its own cadence, independent of main. */
static void worker(void *a, void *b, void *c)
{
	ARG_UNUSED(a);
	ARG_UNUSED(b);
	ARG_UNUSED(c);

	while (1) {
		printk("  [worker] still here at %lld ms\n", k_uptime_get());
		k_msleep(1500); /* sleep 1.5 s — yields the CPU to other threads */
	}
}

int main(void)
{
	printk("\nHello from Zephyr on %s!\n", CONFIG_BOARD);
	printk("Two threads share one CPU below — that hand-off is the RTOS scheduler.\n\n");

	/* Start the worker thread; it begins running immediately (K_NO_WAIT). */
	k_thread_create(&worker_data, worker_stack, WORKER_STACK_SIZE,
			worker, NULL, NULL, NULL,
			WORKER_PRIORITY, 0, K_NO_WAIT);

	int beat = 0;

	while (1) {
		printk("[main]   heartbeat %d at %lld ms\n", beat++, k_uptime_get());
		k_msleep(1000); /* main prints once a second */
	}

	return 0;
}
