<?php
declare(strict_types=1);

namespace App\Core;

final class Router
{
    /** @var array<int, array{method:string, regex:string, handler:callable, middlewares:array}> */
    private array $routes = [];
    private string $prefix = '';
    private array $groupMiddlewares = [];

    public function add(string $method, string $pattern, callable $handler, array $middlewares = []): void
    {
        $fullPattern = $this->prefix . $pattern;
        if ($fullPattern !== '/') {
            $fullPattern = rtrim($fullPattern, '/');
        }
        $regex = preg_replace('#\{([a-zA-Z0-9_]+)\}#', '(?P<$1>[^/]+)', $fullPattern);
        $this->routes[] = [
            'method'      => strtoupper($method),
            'regex'       => '#^' . $regex . '$#',
            'handler'     => $handler,
            'middlewares' => array_merge($this->groupMiddlewares, $middlewares),
        ];
    }

    public function group(string $prefix, callable $callback, array $middlewares = []): void
    {
        $prevPrefix = $this->prefix;
        $prevMiddlewares = $this->groupMiddlewares;

        $this->prefix = $prevPrefix . rtrim($prefix, '/');
        $this->groupMiddlewares = array_merge($prevMiddlewares, $middlewares);

        $callback($this);

        $this->prefix = $prevPrefix;
        $this->groupMiddlewares = $prevMiddlewares;
    }

    public function dispatch(Request $request): JsonResponse
    {
        $allowedMethods = [];

        foreach ($this->routes as $route) {
            if (!preg_match($route['regex'], $request->path, $matches)) {
                continue;
            }
            if ($route['method'] !== $request->method) {
                $allowedMethods[] = $route['method'];
                continue;
            }

            $params = array_filter($matches, 'is_string', ARRAY_FILTER_USE_KEY);
            $core = static fn(Request $req, array $p): JsonResponse => ($route['handler'])($req, $p);

            $pipeline = array_reduce(
                array_reverse($route['middlewares']),
                static fn(callable $next, callable $mw): callable =>
                    static fn(Request $req, array $p): JsonResponse => $mw($req, $p, $next),
                $core
            );

            return $pipeline($request, $params);
        }

        if ($allowedMethods !== []) {
            throw new ApiException(
                405,
                'ERR_METHOD_NOT_ALLOWED',
                'Phương thức HTTP không được hỗ trợ cho endpoint này.',
                'NONE',
                null,
                ['allowed_methods' => array_values(array_unique($allowedMethods))]
            );
        }

        throw new ApiException(404, 'ERR_ROUTE_NOT_FOUND', 'Endpoint không tồn tại.');
    }
}
