<?php
declare(strict_types=1);

if (!defined('WP_UNINSTALL_PLUGIN')) {
    exit;
}

global $wpdb;
$wpdb->query("DROP TABLE IF EXISTS {$wpdb->prefix}sacp_kv");
delete_option('sacp_shop_private_jwk');
delete_option('sacp_agents');
