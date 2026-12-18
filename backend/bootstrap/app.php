<?php

use App\Http\Middleware\EnsureUserIsActive;
use App\Http\Middleware\EnsureWarIsActive;
use App\Http\Middleware\RoleMiddleware;
use App\Support\ApiResponse;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;
use Symfony\Component\HttpKernel\Exception\MethodNotAllowedHttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\HttpKernel\Exception\ThrottleRequestsException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->alias([
            'role' => RoleMiddleware::class,
            'active' => EnsureUserIsActive::class,
            'war.active' => EnsureWarIsActive::class,
        ]);

        $middleware->throttleApi('api');
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request, Throwable $e) => $request->is('api/*') || $request->expectsJson()
        );

        $exceptions->render(function (ValidationException $e, Request $request) {
            if ($request->is('api/*') || $request->expectsJson()) {
                return ApiResponse::error(
                    'VALIDATION_ERROR',
                    'Data yang dikirim tidak valid.',
                    ['errors' => $e->errors()],
                    422,
                );
            }
        });

        $exceptions->render(function (AuthenticationException $e, Request $request) {
            if ($request->is('api/*') || $request->expectsJson()) {
                return ApiResponse::error('UNAUTHENTICATED', 'Sesi Anda telah berakhir. Silakan masuk kembali.', null, 401);
            }
        });

        $exceptions->render(function (AuthorizationException|AccessDeniedHttpException $e, Request $request) {
            if ($request->is('api/*') || $request->expectsJson()) {
                return ApiResponse::error('FORBIDDEN', 'Anda tidak memiliki hak akses untuk aksi ini.', null, 403);
            }
        });

        $exceptions->render(function (ModelNotFoundException|NotFoundHttpException $e, Request $request) {
            if ($request->is('api/*') || $request->expectsJson()) {
                return ApiResponse::error('NOT_FOUND', 'Data atau endpoint yang diminta tidak ditemukan.', null, 404);
            }
        });

        $exceptions->render(function (MethodNotAllowedHttpException $e, Request $request) {
            if ($request->is('api/*') || $request->expectsJson()) {
                return ApiResponse::error('METHOD_NOT_ALLOWED', 'Metode HTTP tidak diizinkan untuk endpoint ini.', null, 405);
            }
        });

        $exceptions->render(function (ThrottleRequestsException $e, Request $request) {
            if ($request->is('api/*') || $request->expectsJson()) {
                $retryAfter = $e->getHeaders()['Retry-After'] ?? null;

                return ApiResponse::error(
                    'TOO_MANY_REQUESTS',
                    'Terlalu banyak permintaan. Silakan coba lagi beberapa saat lagi.',
                    ['retry_after' => $retryAfter],
                    429,
                )->withHeaders($e->getHeaders());
            }
        });

        // Fallback terakhir: semua error tak tertangani pada endpoint API tetap
        // dikembalikan dalam format standar {success:false, error:{code,message,details}}.
        $exceptions->render(function (Throwable $e, Request $request) {
            if ($request->is('api/*') || $request->expectsJson()) {
                $debug = (bool) config('app.debug');

                return ApiResponse::error(
                    'SERVER_ERROR',
                    $debug ? $e->getMessage() : 'Terjadi kesalahan pada server. Silakan coba beberapa saat lagi.',
                    $debug ? [
                        'exception' => $e::class,
                        'file' => $e->getFile(),
                        'line' => $e->getLine(),
                    ] : null,
                    500,
                );
            }
        });
    })->create();
